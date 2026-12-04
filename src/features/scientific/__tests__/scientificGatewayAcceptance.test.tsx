import { act, render, screen, waitFor } from '@testing-library/react-native';
import {
  QueryClient,
  QueryClientProvider,
  onlineManager,
} from '@tanstack/react-query';
import type { PropsWithChildren } from 'react';
import { createHttpClient } from '../../../infrastructure/http/http';
import { estimateFeatures } from '../../map/domain/geometry';
import { EstimateInfoSheet } from '../../map/presentation/EstimateInfoSheet';
import { EstimateDetail } from '../presentation/EstimateDetail';
import { EstimatesScreen } from '../presentation/EstimatesScreen';
import { ScientificJobScreen } from '../presentation/ScientificJobScreen';
import { fetchLakeEstimates } from '../data/estimatesApi';
import { fetchScientificJob } from '../data/jobsApi';
import { useCurrentUser } from '../../auth/application/useCurrentUser';
import { catalogCache } from '../../offline/data/catalogCache';
import * as apiModule from '../../../infrastructure/http/api';

jest.mock('expo-router', () => ({
  Link: jest.requireActual('react-native').Text,
  router: { push: jest.fn(), replace: jest.fn() },
}));
jest.mock('../../auth/application/useCurrentUser', () => ({
  useCurrentUser: jest.fn(),
}));
jest.mock('../../../providers/ConnectivityProvider', () => ({
  useConnectivity: () => 'online',
}));
jest.mock('../../../config/env', () => ({
  env: { apiUrl: 'https://gateway.synthetic.test/api/v1' },
}));

const PANGUIPULLI_LAKE_ID = 'e8ed7889-d7f1-587a-84d0-ee1710418947';
const SYNTHETIC_ESTIMATE_ID = '9a0f4b82-7c21-4d5e-9f11-1234567890ab';
const SYNTHETIC_JOB_ID = '7b2e19c4-3a61-4f88-9012-abcdef123456';
const SYNTHETIC_ORG_ID = '33333333-3333-4333-8333-333333333333';

const syntheticPanguipulliGatewayResponse = {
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
      warnings: ['Fixture sintético alineado al esquema Gateway 831e2cb.'],
      processing_version: 'proc-1.0',
      unmapped_gateway_field: 'stripped-by-parser',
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

function makeWrapper(client: QueryClient) {
  return function Wrapper({ children }: PropsWithChildren) {
    return (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
  };
}

function createMemoryCache() {
  const store = new Map<string, { data: unknown; savedAt: number }>();
  return {
    store,
    read: jest.fn(async (scope: string, key: string) => {
      return store.get(`${scope}::${key}`) ?? null;
    }),
    write: jest.fn(async (scope: string, key: string, data: unknown) => {
      store.set(`${scope}::${key}`, {
        data,
        savedAt: Date.UTC(2026, 11, 4, 4),
      });
    }),
    remove: jest.fn(async (scope: string, key: string) => {
      store.delete(`${scope}::${key}`);
    }),
  };
}

let activeToken: string | null = 'synthetic-token-authorized';
let mockFetcher: jest.Mock;
let memoryCache: ReturnType<typeof createMemoryCache>;
let queryClient: QueryClient;

beforeEach(() => {
  jest.clearAllMocks();
  jest.useRealTimers();
  onlineManager.setOnline(true);
  activeToken = 'synthetic-token-authorized';
  mockFetcher = jest.fn();
  memoryCache = createMemoryCache();
  queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });

  jest.spyOn(catalogCache, 'version').mockReturnValue(1);
  jest.spyOn(catalogCache, 'read').mockImplementation(memoryCache.read);
  jest.spyOn(catalogCache, 'write').mockImplementation(memoryCache.write);
  jest.spyOn(catalogCache, 'remove').mockImplementation(memoryCache.remove);

  const syntheticClient = createHttpClient(
    'https://gateway.synthetic.test/api/v1',
    async () => activeToken,
    mockFetcher as unknown as typeof fetch,
  );
  Object.defineProperty(apiModule, 'api', {
    configurable: true,
    value: syntheticClient,
  });

  jest.mocked(useCurrentUser).mockReturnValue({
    user: { id: 'account-authorized' },
  } as unknown as ReturnType<typeof useCurrentUser>);
});

afterEach(() => {
  queryClient.clear();
  jest.restoreAllMocks();
  jest.useRealTimers();
});

describe('AQU-346 · Coincidencia entre Gateway, marcador y ficha', () => {
  it('preserves exact UUID, coordinates, value and unit from Gateway response to marker, map sheet and detail', async () => {
    mockFetcher.mockResolvedValueOnce(
      jsonResponse(syntheticPanguipulliGatewayResponse),
    );

    const parsed = await fetchLakeEstimates(
      PANGUIPULLI_LAKE_ID,
      undefined,
      apiModule.api,
    );
    expect(parsed.items).toHaveLength(1);
    const point = parsed.items[0];
    expect(point.id).toBe(SYNTHETIC_ESTIMATE_ID);
    expect(point.latitude).toBe(-39.6872);
    expect(point.longitude).toBe(-72.2264);
    expect(point.value).toBe(5.75);
    expect(point.unit).toBe('mg/m³');

    const geojson = estimateFeatures(parsed.items, PANGUIPULLI_LAKE_ID);
    expect(geojson.features).toHaveLength(1);
    expect(geojson.features[0].id).toBe(SYNTHETIC_ESTIMATE_ID);
    expect(geojson.features[0].properties.id).toBe(SYNTHETIC_ESTIMATE_ID);
    expect(geojson.features[0].geometry.coordinates).toEqual([
      -72.2264, -39.6872,
    ]);

    const sheetView = await render(
      <EstimateInfoSheet estimate={point} onClose={jest.fn()} />,
    );
    expect(
      screen.getByText(`Identificador: ${SYNTHETIC_ESTIMATE_ID}`),
    ).toBeTruthy();
    expect(screen.getByText('Coordenadas: -39.6872, -72.2264')).toBeTruthy();
    expect(
      screen.getByText('Resultado: 5.75 mg/m³ · chlorophyll-a'),
    ).toBeTruthy();
    await sheetView.unmount();

    await render(<EstimateDetail estimate={point} />);
    expect(
      screen.getByText(`Resultado: ${SYNTHETIC_ESTIMATE_ID}`),
    ).toBeTruthy();
    expect(screen.getByText('Coordenadas: -39.6872, -72.2264')).toBeTruthy();
    expect(screen.getByText('Valor: 5.75')).toBeTruthy();
    expect(screen.getByText('Unidad: mg/m³')).toBeTruthy();
  });
});

describe('AQU-347 · Seguimiento de trabajo activo y parada al terminar o salir', () => {
  it('polls GET /executions/{job_id} with Bearer and X-Organization-ID through pending/queued/running and stops on completed', async () => {
    jest.useFakeTimers();
    const sequence = ['pending', 'queued', 'running', 'completed'] as const;
    let call = 0;

    mockFetcher.mockImplementation(async (url: string, init?: RequestInit) => {
      const headers = new Headers(init?.headers);
      expect(url).toBe(
        `https://gateway.synthetic.test/api/v1/executions/${SYNTHETIC_JOB_ID}`,
      );
      expect(headers.get('Authorization')).toBe(
        'Bearer synthetic-token-authorized',
      );
      expect(headers.get('X-Organization-ID')).toBe(SYNTHETIC_ORG_ID);
      const status = sequence[Math.min(call, sequence.length - 1)];
      call += 1;
      return jsonResponse({
        job_id: SYNTHETIC_JOB_ID,
        job_type: 'estimation',
        status,
        config: { model_id: 'baseline-rf', scene_id: 'scene-1' },
        created_at: '2026-12-04T14:00:00+00:00',
        updated_at: status === 'pending' ? null : '2026-12-04T14:01:00+00:00',
      });
    });

    await render(
      <ScientificJobScreen
        jobId={SYNTHETIC_JOB_ID}
        organizationId={SYNTHETIC_ORG_ID}
      />,
      { wrapper: makeWrapper(queryClient) },
    );

    await waitFor(() =>
      expect(screen.getByText('Estado: Pendiente')).toBeTruthy(),
    );
    expect(screen.getByText('Actualizado: No informado')).toBeTruthy();
    expect(mockFetcher).toHaveBeenCalledTimes(1);

    await act(async () => {
      jest.advanceTimersByTime(5_000);
    });
    await waitFor(() =>
      expect(screen.getByText('Estado: En cola')).toBeTruthy(),
    );
    expect(mockFetcher).toHaveBeenCalledTimes(2);

    await act(async () => {
      jest.advanceTimersByTime(5_000);
    });
    await waitFor(() =>
      expect(screen.getByText('Estado: En ejecución')).toBeTruthy(),
    );
    expect(mockFetcher).toHaveBeenCalledTimes(3);

    await act(async () => {
      jest.advanceTimersByTime(5_000);
    });
    await waitFor(() =>
      expect(screen.getByText('Estado: Completado')).toBeTruthy(),
    );
    expect(mockFetcher).toHaveBeenCalledTimes(4);

    await act(async () => {
      jest.advanceTimersByTime(20_000);
    });
    expect(mockFetcher).toHaveBeenCalledTimes(4);
  });

  it('aborts in-flight requests and stops polling when unmounting the job screen', async () => {
    jest.useFakeTimers();
    const signals: AbortSignal[] = [];

    mockFetcher.mockImplementation(async (_url: string, init?: RequestInit) => {
      if (init?.signal) signals.push(init.signal);
      if (signals.length === 1) {
        return jsonResponse({
          job_id: SYNTHETIC_JOB_ID,
          job_type: 'training',
          status: 'running',
          config: {},
          created_at: '2026-12-04T14:00:00+00:00',
          updated_at: '2026-12-04T14:00:30+00:00',
        });
      }
      return new Promise((_resolve, reject) => {
        init?.signal?.addEventListener(
          'abort',
          () => reject(new Error('Aborted')),
          { once: true },
        );
      });
    });

    const view = await render(
      <ScientificJobScreen
        jobId={SYNTHETIC_JOB_ID}
        organizationId={SYNTHETIC_ORG_ID}
      />,
      { wrapper: makeWrapper(queryClient) },
    );

    await waitFor(() =>
      expect(screen.getByText('Estado: En ejecución')).toBeTruthy(),
    );
    expect(mockFetcher).toHaveBeenCalledTimes(1);

    await act(async () => {
      jest.advanceTimersByTime(5_000);
    });
    expect(mockFetcher).toHaveBeenCalledTimes(2);
    expect(signals[1]?.aborted).toBe(false);

    await view.unmount();
    expect(signals[1]?.aborted).toBe(true);

    await act(async () => {
      jest.advanceTimersByTime(20_000);
    });
    expect(mockFetcher).toHaveBeenCalledTimes(2);
  });
});

describe('AQU-348 · Control de acceso entre cuenta autorizada y restringida', () => {
  it('allows an authorized account to read lake estimates and blocks a restricted account without leaking prior data', async () => {
    mockFetcher.mockImplementation(async (_url: string, init?: RequestInit) => {
      const auth = new Headers(init?.headers).get('Authorization');
      if (auth === 'Bearer synthetic-token-authorized') {
        return jsonResponse(syntheticPanguipulliGatewayResponse, 200);
      }
      return jsonResponse(
        {
          error: 'HTTP Error',
          message: 'SENSITIVE_POLICY_DETAIL_MUST_NOT_LEAK',
          correlation_id: 'corr-403',
        },
        403,
      );
    });

    const view = await render(
      <EstimatesScreen lakeId={PANGUIPULLI_LAKE_ID} />,
      { wrapper: makeWrapper(queryClient) },
    );

    await waitFor(() =>
      expect(screen.getByText('Valor: 5.75 mg/m³')).toBeTruthy(),
    );
    expect(memoryCache.write).toHaveBeenCalledTimes(1);

    activeToken = 'synthetic-token-restricted';
    jest.mocked(useCurrentUser).mockReturnValue({
      user: { id: 'account-restricted' },
    } as unknown as ReturnType<typeof useCurrentUser>);

    await view.rerender(<EstimatesScreen lakeId={PANGUIPULLI_LAKE_ID} />);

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
    expect(memoryCache.remove).toHaveBeenCalledTimes(1);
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
    'isolates live job queries across accounts and handles HTTP $status without exposing authorized job data',
    async ({ status, expectedMessage }) => {
      mockFetcher.mockImplementation(
        async (_url: string, init?: RequestInit) => {
          const auth = new Headers(init?.headers).get('Authorization');
          if (auth === 'Bearer synthetic-token-authorized') {
            return jsonResponse({
              job_id: SYNTHETIC_JOB_ID,
              job_type: 'estimation',
              status: 'completed',
              config: {},
              created_at: '2026-12-04T14:00:00+00:00',
              updated_at: '2026-12-04T14:02:00+00:00',
            });
          }
          return jsonResponse(
            {
              error: 'Forbidden',
              message: 'SECRET_ORG_MEMBERSHIP_DETAIL',
              correlation_id: 'corr-job',
            },
            status,
          );
        },
      );

      await expect(
        fetchScientificJob(
          SYNTHETIC_JOB_ID,
          SYNTHETIC_ORG_ID,
          undefined,
          apiModule.api,
        ),
      ).resolves.toMatchObject({ id: SYNTHETIC_JOB_ID, status: 'completed' });

      const view = await render(
        <ScientificJobScreen
          jobId={SYNTHETIC_JOB_ID}
          organizationId={SYNTHETIC_ORG_ID}
        />,
        { wrapper: makeWrapper(queryClient) },
      );

      await waitFor(() =>
        expect(screen.getByText('Estado: Completado')).toBeTruthy(),
      );

      activeToken = 'synthetic-token-restricted';
      jest.mocked(useCurrentUser).mockReturnValue({
        user: { id: 'account-restricted' },
      } as unknown as ReturnType<typeof useCurrentUser>);

      await view.rerender(
        <ScientificJobScreen
          jobId={SYNTHETIC_JOB_ID}
          organizationId={SYNTHETIC_ORG_ID}
        />,
      );

      await waitFor(() =>
        expect(screen.getByText(expectedMessage)).toBeTruthy(),
      );
      expect(screen.queryByText('Estado: Completado')).toBeNull();
      expect(screen.queryByText(/SECRET_ORG_MEMBERSHIP_DETAIL/)).toBeNull();
      expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull();
    },
  );
});
