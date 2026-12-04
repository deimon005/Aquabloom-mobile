import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import {
  focusManager,
  onlineManager,
  QueryClientProvider,
} from '@tanstack/react-query';
import { type PropsWithChildren } from 'react';
import { createHttpClient } from '../../../infrastructure/http/http';
import * as apiModule from '../../../infrastructure/http/api';
import { createAppQueryClient } from '../../../providers/AppProviders';
import {
  AuthProvider,
  useCurrentUser,
} from '../../auth/application/AuthProvider';
import { authFixture, sessionFor } from '../../auth/__tests__/authFixture';
import * as catalogCacheModule from '../../offline/data/catalogCache';
import { EstimateScreen } from '../presentation/EstimateScreen';
import { EstimatesScreen } from '../presentation/EstimatesScreen';
import { ScientificJobScreen } from '../presentation/ScientificJobScreen';
import { SCIENTIFIC_JOB_POLL_INTERVAL_MS } from '../application/useScientific';

jest.mock('expo-router', () => ({
  Link: jest.requireActual('react-native').Text,
  router: { push: jest.fn(), replace: jest.fn() },
  useIsFocused: jest.fn(() => true),
}));
jest.mock('../../../infrastructure/auth/authClient', () => ({
  authClient: null,
}));
jest.mock('../../../providers/ConnectivityProvider', () => ({
  useConnectivity: () =>
    (
      jest.requireActual(
        '@tanstack/react-query',
      ) as typeof import('@tanstack/react-query')
    ).onlineManager.isOnline()
      ? 'online'
      : 'offline',
}));
jest.mock('../../../config/env', () => ({
  env: { apiUrl: 'https://gateway.synthetic.test/api/v1' },
}));

const PANGUIPULLI_LAKE_ID = 'e8ed7889-d7f1-587a-84d0-ee1710418947';
const SYNTHETIC_ESTIMATE_ID = '9a0f4b82-7c21-4d5e-9f11-1234567890ab';
const SYNTHETIC_JOB_ID = '7b2e19c4-3a61-4f88-9012-abcdef123456';
const SYNTHETIC_ORG_ID = '33333333-3333-4333-8333-333333333333';
const OTHER_ORG_ID = '55555555-5555-4555-8555-555555555555';

const authorizedEstimatesPayload = {
  items: [
    {
      id: SYNTHETIC_ESTIMATE_ID,
      lake_id: PANGUIPULLI_LAKE_ID,
      point_id: '10108003-K',
      latitude: -39.6872,
      longitude: -72.2264,
      value: 5.75,
      unit: 'mg/m³',
      variable: 'chlorophyll-a',
      observed_at: '2026-12-04T14:00:00+00:00',
      status: 'experimental',
      scene_id: 'S2A_MSIL2A_20261204_SYNTHETIC',
      model_id: 'baseline-rf',
      model_version: '1.2.0-synthetic',
      dataset_id: 'ds-panguipulli-synthetic',
      dataset_version: '2026.12',
      warnings: ['Fixture sintético de control de acceso AQU-348.'],
      processing_version: 'proc-1.0',
    },
  ],
  model_status: 'experimental' as const,
  scope: 'historical_dataset_points' as const,
};

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as unknown as Response;
}

jest.mock('../../offline/data/catalogCache', () => {
  let identity: string | null = null;
  let generation = 1;
  const store = new Map<string, { data: unknown; savedAt: number }>();
  const catalogCache = {
    store,
    version: () => generation,
    now: () => Date.UTC(2026, 11, 4, 12),
    read: jest.fn(async (scope: string, key: string) => {
      return store.get(`${scope}::${key}`) ?? null;
    }),
    write: jest.fn(async (scope: string, key: string, data: unknown) => {
      store.set(`${scope}::${key}`, {
        data,
        savedAt: Date.UTC(2026, 11, 4, 12),
      });
    }),
    remove: jest.fn(async (scope: string, key: string) => {
      store.delete(`${scope}::${key}`);
    }),
    clear: jest.fn(async () => {
      generation += 1;
      store.clear();
    }),
  };
  return {
    catalogCache,
    setCatalogIdentity: jest.fn((userId: string | null) => {
      if (identity === userId) return;
      identity = userId;
      void catalogCache.clear();
    }),
    clearCatalogCache: jest.fn(() => catalogCache.clear()),
    __resetMockIdentity: () => {
      identity = null;
      generation = 1;
      store.clear();
    },
  };
});

function makeAuthWrapper(
  authClient: ReturnType<typeof authFixture>['client'],
  queryClient: ReturnType<typeof createAppQueryClient>,
) {
  return function Wrapper({ children }: PropsWithChildren) {
    return (
      <QueryClientProvider client={queryClient}>
        <AuthProvider client={authClient}>{children}</AuthProvider>
      </QueryClientProvider>
    );
  };
}

function SignOutTrigger() {
  const { signOut } = useCurrentUser();
  return (
    <TextTrigger
      label="Cerrar sesión de prueba"
      onPress={() => void signOut()}
    />
  );
}

function TextTrigger({
  label,
  onPress,
}: {
  label: string;
  onPress: () => void;
}) {
  const { Pressable, Text } = jest.requireActual(
    'react-native',
  ) as typeof import('react-native');
  return (
    <Pressable accessibilityRole="button" onPress={onPress}>
      <Text>{label}</Text>
    </Pressable>
  );
}

describe('AQU-348 · Control de acceso científico (cuenta autorizada vs restringida)', () => {
  const originalApiDescriptor = Object.getOwnPropertyDescriptor(
    apiModule,
    'api',
  );
  const clients: ReturnType<typeof createAppQueryClient>[] = [];
  let activeToken: string | null;
  let mockFetcher: jest.Mock;
  const memoryCache = catalogCacheModule.catalogCache as unknown as {
    store: Map<string, { data: unknown; savedAt: number }>;
    read: jest.Mock;
    write: jest.Mock;
    remove: jest.Mock;
    clear: jest.Mock;
  };

  function createMountedClient() {
    const client = createAppQueryClient();
    client.setDefaultOptions({
      queries: {
        ...client.getDefaultOptions().queries,
        gcTime: 0,
      },
    });
    client.mount();
    clients.push(client);
    return client;
  }

  beforeEach(() => {
    jest.clearAllMocks();
    jest.useRealTimers();
    onlineManager.setOnline(true);
    focusManager.setFocused(true);
    activeToken = 'synthetic-token-authorized';
    mockFetcher = jest.fn();
    (
      catalogCacheModule as unknown as { __resetMockIdentity: () => void }
    ).__resetMockIdentity();

    const syntheticClient = createHttpClient(
      'https://gateway.synthetic.test/api/v1',
      async () => activeToken,
      mockFetcher as unknown as typeof fetch,
    );
    Object.defineProperty(apiModule, 'api', {
      configurable: true,
      value: syntheticClient,
    });
  });

  afterEach(async () => {
    jest.useRealTimers();
    await cleanup();
    for (const client of clients.splice(0)) {
      client.clear();
      client.unmount();
    }
    if (originalApiDescriptor) {
      Object.defineProperty(apiModule, 'api', originalApiDescriptor);
    }
    jest.restoreAllMocks();
    onlineManager.setOnline(true);
    focusManager.setFocused(true);
  });

  it('permite consultar estimaciones con cuenta autorizada y rechaza 403 en cuenta restringida sin exponer caché ni datos previos', async () => {
    mockFetcher.mockImplementation(async (_url: string, init?: RequestInit) => {
      const auth = new Headers(init?.headers).get('Authorization');
      if (auth === 'Bearer synthetic-token-authorized') {
        return jsonResponse(authorizedEstimatesPayload, 200);
      }
      return jsonResponse(
        {
          error: 'HTTP Error',
          message: 'SENSITIVE_POLICY_DETAIL_MUST_NOT_LEAK',
          correlation_id: 'corr-403-estimates',
        },
        403,
      );
    });

    const queryClient = createMountedClient();
    const auth = authFixture(
      sessionFor('account-authorized', 'authorized@example.test'),
    );

    await render(<EstimatesScreen lakeId={PANGUIPULLI_LAKE_ID} />, {
      wrapper: makeAuthWrapper(auth.client, queryClient),
    });

    await waitFor(() =>
      expect(screen.getByText('Valor: 5.75 mg/m³')).toBeTruthy(),
    );
    expect(screen.getByText('Punto o estación: 10108003-K')).toBeTruthy();
    expect(memoryCache.write).toHaveBeenCalledTimes(1);
    expect(memoryCache.store.size).toBe(1);

    // Cambio de cuenta desde autorizada hacia restringida dentro del AuthProvider real.
    activeToken = 'synthetic-token-restricted';
    await act(async () => {
      auth.emit(
        'SIGNED_IN',
        sessionFor('account-restricted', 'restricted@example.test'),
      );
    });

    await waitFor(() =>
      expect(
        screen.getByText(
          'No tienes permiso para consultar estos datos científicos.',
        ),
      ).toBeTruthy(),
    );
    expect(screen.queryByText('Valor: 5.75 mg/m³')).toBeNull();
    expect(screen.queryByText('Punto o estación: 10108003-K')).toBeNull();
    expect(
      screen.queryByText(/SENSITIVE_POLICY_DETAIL_MUST_NOT_LEAK/),
    ).toBeNull();
    expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull();
    expect(memoryCache.clear).toHaveBeenCalled();
    expect(memoryCache.store.size).toBe(0);

    // Incluso si la cuenta restringida queda sin conexión, no hereda datos cacheados.
    await act(async () => {
      onlineManager.setOnline(false);
    });
    expect(screen.queryByText('Valor: 5.75 mg/m³')).toBeNull();
  });

  it.each([
    {
      status: 403,
      expectedMessage:
        'No tienes permiso para consultar estos datos científicos.',
    },
    {
      status: 404,
      expectedMessage: 'No encontramos el resultado o trabajo solicitado.',
    },
  ])(
    'oculta el detalle de estimación y purga la caché offline cuando la cuenta recibe HTTP $status',
    async ({ status, expectedMessage }) => {
      let allowAccess = true;
      mockFetcher.mockImplementation(async () => {
        if (allowAccess) {
          return jsonResponse(authorizedEstimatesPayload, 200);
        }
        return jsonResponse(
          {
            error: 'HTTP Error',
            message: 'SECRET_ESTIMATE_ACL_TRACE',
            correlation_id: 'corr-detail-acl',
          },
          status,
        );
      });

      const queryClient = createMountedClient();
      const auth = authFixture(
        sessionFor('account-authorized', 'authorized@example.test'),
      );

      await render(
        <EstimateScreen
          lakeId={PANGUIPULLI_LAKE_ID}
          estimateId={SYNTHETIC_ESTIMATE_ID}
        />,
        { wrapper: makeAuthWrapper(auth.client, queryClient) },
      );

      await waitFor(() => expect(screen.getByText('Valor: 5.75')).toBeTruthy());
      expect(memoryCache.store.size).toBe(1);

      // Se revoca el permiso del usuario y vuelve a consultar al recuperar foco de app.
      allowAccess = false;
      await act(async () => {
        await queryClient.refetchQueries({
          queryKey: ['scientific'],
        });
      });

      await waitFor(() =>
        expect(screen.getByText(expectedMessage)).toBeTruthy(),
      );
      expect(screen.queryByText('Valor: 5.75')).toBeNull();
      expect(
        screen.queryByText(/Escena de origen: S2A_MSIL2A_20261204_SYNTHETIC/),
      ).toBeNull();
      expect(screen.queryByText(/SECRET_ESTIMATE_ACL_TRACE/)).toBeNull();
      expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull();
      expect(memoryCache.remove).toHaveBeenCalledTimes(1);
      expect(memoryCache.store.size).toBe(0);

      // Si luego cae la conexión, no resurge el snapshot revocado desde caché SQLite.
      await act(async () => {
        onlineManager.setOnline(false);
        await queryClient.refetchQueries({ queryKey: ['scientific'] });
      });

      await waitFor(() =>
        expect(
          screen.getByText(
            /No hay datos guardados vigentes para esta consulta/,
          ),
        ).toBeTruthy(),
      );
      expect(screen.queryByText('Valor: 5.75')).toBeNull();
    },
  );

  it('limpia la caché científica en memoria y SQLite al cerrar sesión e iniciar con cuenta restringida', async () => {
    mockFetcher.mockImplementation(async (_url: string, init?: RequestInit) => {
      const auth = new Headers(init?.headers).get('Authorization');
      if (auth === 'Bearer synthetic-token-authorized') {
        return jsonResponse(authorizedEstimatesPayload, 200);
      }
      return jsonResponse(
        {
          error: 'Forbidden',
          message: 'RESTRICTED_ACCOUNT_DETAIL',
        },
        403,
      );
    });

    const queryClient = createMountedClient();
    const auth = authFixture(
      sessionFor('account-authorized', 'authorized@example.test'),
    );

    const view = await render(
      <>
        <SignOutTrigger />
        <EstimatesScreen lakeId={PANGUIPULLI_LAKE_ID} />
      </>,
      { wrapper: makeAuthWrapper(auth.client, queryClient) },
    );

    await waitFor(() =>
      expect(screen.getByText('Valor: 5.75 mg/m³')).toBeTruthy(),
    );
    expect(memoryCache.store.size).toBe(1);

    await fireEvent.press(screen.getByText('Cerrar sesión de prueba'));
    await waitFor(() => expect(auth.signOut).toHaveBeenCalledTimes(1));
    expect(memoryCache.clear).toHaveBeenCalled();
    expect(memoryCache.store.size).toBe(0);
    expect(
      queryClient.getQueryData([
        'scientific',
        'https://gateway.synthetic.test/api/v1',
        'account-authorized',
        'live',
        'estimates',
        PANGUIPULLI_LAKE_ID,
        false,
      ]),
    ).toBeUndefined();
    expect(
      queryClient
        .getQueryCache()
        .findAll()
        .every(
          (entry) =>
            entry.state.data === undefined &&
            entry.queryKey[2] !== 'account-authorized',
        ),
    ).toBe(true);

    activeToken = 'synthetic-token-restricted';
    await act(async () => {
      auth.emit(
        'SIGNED_IN',
        sessionFor('account-restricted', 'restricted@example.test'),
      );
    });

    await waitFor(() =>
      expect(
        screen.getByText(
          'No tienes permiso para consultar estos datos científicos.',
        ),
      ).toBeTruthy(),
    );
    expect(screen.queryByText('Valor: 5.75 mg/m³')).toBeNull();
    expect(screen.queryByText(/RESTRICTED_ACCOUNT_DETAIL/)).toBeNull();
    await view.unmount();
  });

  it.each([
    {
      status: 403,
      expectedMessage:
        'No tienes permiso para consultar estos datos científicos.',
    },
    {
      status: 404,
      expectedMessage: 'No encontramos el resultado o trabajo solicitado.',
    },
  ])(
    'aísla trabajos por cuenta/organización, detiene polling y bloquea refetchOnWindowFocus ante HTTP $status',
    async ({ status, expectedMessage }) => {
      jest.useFakeTimers();
      let allowOrgAccess = true;
      mockFetcher.mockImplementation(
        async (_url: string, init?: RequestInit) => {
          const headers = new Headers(init?.headers);
          const auth = headers.get('Authorization');
          const org = headers.get('X-Organization-ID');
          if (
            auth === 'Bearer synthetic-token-authorized' &&
            org === SYNTHETIC_ORG_ID &&
            allowOrgAccess
          ) {
            return jsonResponse({
              job_id: SYNTHETIC_JOB_ID,
              job_type: 'estimation',
              status: 'running',
              config: { secret_bucket: 'private-s3' },
              result: { internal_path: '/var/data/secret.bin' },
              traceability_evidence: { host: 'worker-01' },
              error_message: 'INTERNAL_DEBUG_FIELD',
              created_at: '2026-12-04T14:00:00+00:00',
              updated_at: '2026-12-04T14:02:00+00:00',
            });
          }
          return jsonResponse(
            {
              error: 'Forbidden',
              message: 'SECRET_ORG_MEMBERSHIP_DETAIL',
              correlation_id: 'corr-job-acl',
            },
            status,
          );
        },
      );

      const queryClient = createMountedClient();
      const auth = authFixture(
        sessionFor('account-authorized', 'authorized@example.test'),
      );

      const view = await render(
        <ScientificJobScreen
          jobId={SYNTHETIC_JOB_ID}
          organizationId={SYNTHETIC_ORG_ID}
        />,
        { wrapper: makeAuthWrapper(auth.client, queryClient) },
      );

      await waitFor(() =>
        expect(screen.getByText('Estado: En ejecución')).toBeTruthy(),
      );
      expect(mockFetcher).toHaveBeenCalledTimes(1);
      expect(
        new Headers(mockFetcher.mock.calls[0][1]?.headers).get(
          'X-Organization-ID',
        ),
      ).toBe(SYNTHETIC_ORG_ID);
      expect(screen.queryByText(/INTERNAL_DEBUG_FIELD/)).toBeNull();
      expect(screen.queryByText(/private-s3/)).toBeNull();
      expect(memoryCache.write).not.toHaveBeenCalled();

      // El permiso se revoca antes del siguiente tick de polling.
      allowOrgAccess = false;
      await act(async () => {
        jest.advanceTimersByTime(SCIENTIFIC_JOB_POLL_INTERVAL_MS);
      });

      await waitFor(() =>
        expect(screen.getByText(expectedMessage)).toBeTruthy(),
      );
      expect(screen.queryByText('Estado: En ejecución')).toBeNull();
      expect(screen.queryByText(/SECRET_ORG_MEMBERSHIP_DETAIL/)).toBeNull();
      expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull();
      expect(mockFetcher).toHaveBeenCalledTimes(2);

      // Al volver al primer plano o pasar el tiempo, no reconsulta un trabajo rechazado.
      await act(async () => {
        focusManager.setFocused(false);
        focusManager.setFocused(true);
        jest.advanceTimersByTime(SCIENTIFIC_JOB_POLL_INTERVAL_MS * 3);
      });
      expect(mockFetcher).toHaveBeenCalledTimes(2);

      // Cambio a otra organización o cuenta restringida mantiene aislamiento completo.
      activeToken = 'synthetic-token-restricted';
      await act(async () => {
        auth.emit(
          'SIGNED_IN',
          sessionFor('account-restricted', 'restricted@example.test'),
        );
      });
      await view.rerender(
        <ScientificJobScreen
          jobId={SYNTHETIC_JOB_ID}
          organizationId={OTHER_ORG_ID}
        />,
      );

      await waitFor(() =>
        expect(screen.getByText(expectedMessage)).toBeTruthy(),
      );
      expect(screen.queryByText('Estado: En ejecución')).toBeNull();
      expect(memoryCache.write).not.toHaveBeenCalled();
      await view.unmount();
    },
  );
});
