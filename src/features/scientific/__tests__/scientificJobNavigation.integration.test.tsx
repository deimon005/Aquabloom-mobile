import 'expo-router/build/testing-library/mocks';
import {
  act,
  cleanup,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import { AppState, Platform, type AppStateStatus } from 'react-native';
import { onlineManager } from '@tanstack/react-query';
import { ExpoRoot, router } from 'expo-router';
import { getMockContext } from 'expo-router/build/testing-library/mock-config';
import { store } from 'expo-router/build/global-state/router-store';
import RootLayout from '../../../app/_layout';
import Login from '../../../app/login';
import TabLayout from '../../../app/(tabs)/_layout';
import HomeRoute from '../../../app/(tabs)/index';
import CatalogRoute from '../../../app/(tabs)/catalog';
import MapRoute from '../../../app/(tabs)/map';
import ProfileRoute from '../../../app/(tabs)/profile';
import LakeDetailRoute from '../../../app/lakes/[id]';
import ObservationsRoute from '../../../app/lakes/[id]/observations';
import StationRoute from '../../../app/lakes/[id]/stations/[stationId]';
import EstimatesRoute from '../../../app/lakes/[id]/estimates/index';
import EstimateRoute from '../../../app/lakes/[id]/estimates/[estimateId]';
import JobRoute from '../../../app/scientific/jobs/[jobId]';
import NotFoundRoute from '../../../app/+not-found';
import { api } from '../../../infrastructure/http/api';
import { SCIENTIFIC_JOB_POLL_INTERVAL_MS } from '../application/useScientific';

const jobId = '44444444-4444-4444-8444-444444444441';
const organizationId = '33333333-3333-4333-8333-333333333333';
const mockLakeId = '11111111-1111-4111-8111-111111111111';

jest.mock('@tanstack/react-query', () => {
  const actual = jest.requireActual<typeof import('@tanstack/react-query')>(
    '@tanstack/react-query',
  );
  return {
    ...actual,
    QueryClient: class extends actual.QueryClient {
      constructor(
        options?: ConstructorParameters<typeof actual.QueryClient>[0],
      ) {
        super({
          ...options,
          defaultOptions: {
            ...options?.defaultOptions,
            queries: { ...options?.defaultOptions?.queries, gcTime: 0 },
          },
        });
      }
    },
  };
});

jest.mock('@react-native-community/netinfo', () => ({
  __esModule: true,
  default: { addEventListener: jest.fn(() => jest.fn()) },
}));
jest.mock('../../map/presentation/LakeMap', () => ({ LakeMap: () => null }));
jest.mock('../../observations/data/observationStore', () => ({
  observationStore: {
    durability: 'device',
    latest: jest.fn(async () => null),
    save: jest.fn(async () => undefined),
    list: jest.fn(async () => []),
    remove: jest.fn(async () => undefined),
  },
}));
jest.mock('../../../config/env', () => {
  const apiUrl = 'https://gateway.example.test/api/v1';
  return {
    env: { apiUrl },
    environment: { success: true, data: { apiUrl } },
  };
});
const previousOrgEnv = process.env.EXPO_PUBLIC_SCIENTIFIC_JOB_ORGANIZATION_ID;

jest.mock('../application/scientificSource', () => {
  process.env.EXPO_PUBLIC_SCIENTIFIC_JOB_ORGANIZATION_ID =
    '33333333-3333-4333-8333-333333333333';
  return jest.requireActual('../application/scientificSource');
});
jest.mock('../../../infrastructure/auth/authClient', () => ({
  authClient: {
    auth: {
      getSession: jest.fn(async () => ({
        data: {
          session: {
            access_token: 'test-token',
            refresh_token: 'refresh',
            expires_in: 3600,
            token_type: 'bearer',
            user: {
              id: '33333333-3333-4333-8333-333333333333',
              email: 'test@example.com',
              app_metadata: { role: 'researcher' },
            },
          },
        },
        error: null,
      })),
      onAuthStateChange: jest.fn(() => ({
        data: { subscription: { unsubscribe: jest.fn() } },
      })),
      signOut: jest.fn(async () => ({ error: null })),
    },
  },
}));
jest.mock('../../../infrastructure/http/api', () => ({
  api: jest.fn(),
}));

const appRoutes = {
  _layout: RootLayout,
  login: Login,
  '(tabs)/_layout': TabLayout,
  '(tabs)/index': HomeRoute,
  '(tabs)/catalog': CatalogRoute,
  '(tabs)/map': MapRoute,
  '(tabs)/profile': ProfileRoute,
  'lakes/[id]': LakeDetailRoute,
  'lakes/[id]/observations': ObservationsRoute,
  'lakes/[id]/stations/[stationId]': StationRoute,
  'lakes/[id]/estimates/index': EstimatesRoute,
  'lakes/[id]/estimates/[estimateId]': EstimateRoute,
  'scientific/jobs/[jobId]': JobRoute,
  '+not-found': NotFoundRoute,
};

function gatewayJobPayload(
  status:
    'pending' | 'queued' | 'running' | 'completed' | 'failed' | 'cancelled',
  updatedAt = '2026-12-04T06:00:00Z',
) {
  return {
    job_id: jobId,
    job_type: 'estimation' as const,
    status,
    config: { lake_id: mockLakeId },
    result: null,
    traceability_evidence: null,
    dataset_version_id: null,
    model_version_id: null,
    scene_id: null,
    requested_by: null,
    error_message: null,
    created_at: '2026-12-04T05:59:00Z',
    started_at: '2026-12-04T05:59:30Z',
    completed_at:
      status === 'completed' || status === 'failed' || status === 'cancelled'
        ? updatedAt
        : null,
    updated_at: updatedAt,
  };
}

async function mountJobRoute() {
  process.env.EXPO_ROUTER_IMPORT_MODE = 'sync';
  const context = getMockContext(appRoutes);
  return render(
    <ExpoRoot
      context={context}
      location={new URL(`/scientific/jobs/${jobId}`, 'http://localhost')}
    />,
  );
}

function executionCalls() {
  return jest
    .mocked(api!)
    .mock.calls.filter(([path]) => path === `/executions/${jobId}`);
}

describe('AQU-347 integración de navegación, foco y ciclo de vida del seguimiento científico', () => {
  const originalPlatform = Platform.OS;
  const originalAppState = AppState.currentState;
  const appStateListeners = new Set<(state: AppStateStatus) => void>();

  beforeEach(() => {
    jest.clearAllMocks();
    onlineManager.setOnline(true);
    appStateListeners.clear();
    AppState.currentState = 'active';
    Object.defineProperty(Platform, 'OS', {
      configurable: true,
      value: 'android',
    });
    jest
      .spyOn(AppState, 'addEventListener')
      .mockImplementation((_event, listener) => {
        appStateListeners.add(listener);
        return {
          remove: () => {
            appStateListeners.delete(listener);
          },
        } as ReturnType<typeof AppState.addEventListener>;
      });
  });

  let activeView: Awaited<ReturnType<typeof mountJobRoute>> | null = null;

  afterAll(() => {
    if (previousOrgEnv === undefined) {
      delete process.env.EXPO_PUBLIC_SCIENTIFIC_JOB_ORGANIZATION_ID;
    } else {
      process.env.EXPO_PUBLIC_SCIENTIFIC_JOB_ORGANIZATION_ID = previousOrgEnv;
    }
  });

  afterEach(async () => {
    if (activeView) {
      await activeView.unmount();
      activeView = null;
    }
    jest.useRealTimers();
    await cleanup();
    AppState.currentState = originalAppState;
    Object.defineProperty(Platform, 'OS', {
      configurable: true,
      value: originalPlatform,
    });
    jest.restoreAllMocks();
    onlineManager.setOnline(true);
  });

  it('pollea mientras el trabajo está activo, se detiene al navegar fuera del Stack sin desmontar, retoma al volver y se detiene al completar', async () => {
    jest.useFakeTimers();
    const responses = [
      gatewayJobPayload('pending', '2026-12-04T06:00:00Z'),
      gatewayJobPayload('running', '2026-12-04T06:00:05Z'),
      gatewayJobPayload('running', '2026-12-04T06:00:10Z'),
      gatewayJobPayload('completed', '2026-12-04T06:00:15Z'),
    ];
    let index = 0;
    jest.mocked(api!).mockImplementation(async (path: string) => {
      if (path === '/health') return { status: 'ok' };
      if (path.startsWith('/lakes?')) {
        return { items: [], page: 1, page_size: 20, total: 0 };
      }
      if (path === `/executions/${jobId}`) {
        const next = responses[Math.min(index, responses.length - 1)];
        index += 1;
        return next;
      }
      throw new Error(`Unexpected API path: ${path}`);
    });

    const view = await mountJobRoute();
    activeView = view;

    expect(await screen.findByText('Estado: Pendiente')).toBeTruthy();
    expect(store.getRouteInfo().pathname).toBe(`/scientific/jobs/${jobId}`);
    expect(executionCalls()).toHaveLength(1);
    expect(executionCalls()[0][1]).toMatchObject({
      headers: { 'X-Organization-ID': organizationId },
    });

    await act(async () => {
      jest.advanceTimersByTime(SCIENTIFIC_JOB_POLL_INTERVAL_MS);
    });
    expect(await screen.findByText('Estado: En ejecución')).toBeTruthy();
    expect(executionCalls()).toHaveLength(2);

    // Navegación push sobre el Stack: la pantalla del trabajo sigue montada pero pierde foco.
    await act(async () => {
      router.push({
        pathname: '/lakes/[id]/estimates',
        params: { id: mockLakeId, demo: '1' },
      });
    });
    await waitFor(() => {
      expect(store.getRouteInfo().pathname).toBe(
        `/lakes/${mockLakeId}/estimates`,
      );
    });

    await act(async () => {
      jest.advanceTimersByTime(SCIENTIFIC_JOB_POLL_INTERVAL_MS * 4);
      onlineManager.setOnline(false);
      onlineManager.setOnline(true);
    });
    expect(executionCalls()).toHaveLength(2);

    // Regreso al trabajo sin remontar: refresca de inmediato y continúa polling hasta terminal.
    await act(async () => {
      router.back();
    });
    await waitFor(() => {
      expect(store.getRouteInfo().pathname).toBe(`/scientific/jobs/${jobId}`);
      expect(executionCalls()).toHaveLength(3);
    });
    expect(screen.getByText('Estado: En ejecución')).toBeTruthy();

    await act(async () => {
      jest.advanceTimersByTime(SCIENTIFIC_JOB_POLL_INTERVAL_MS);
    });
    expect(await screen.findByText('Estado: Completado')).toBeTruthy();
    expect(executionCalls()).toHaveLength(4);

    // Al estar completado, ni más tiempo ni navegar fuera/volver disparan nuevas consultas.
    await act(async () => {
      jest.advanceTimersByTime(SCIENTIFIC_JOB_POLL_INTERVAL_MS * 4);
      router.push({
        pathname: '/lakes/[id]/estimates',
        params: { id: mockLakeId, demo: '1' },
      });
    });
    await waitFor(() => {
      expect(store.getRouteInfo().pathname).toBe(
        `/lakes/${mockLakeId}/estimates`,
      );
    });
    await act(async () => {
      router.back();
    });
    await waitFor(() => {
      expect(store.getRouteInfo().pathname).toBe(`/scientific/jobs/${jobId}`);
    });
    await act(async () => {
      jest.advanceTimersByTime(SCIENTIFIC_JOB_POLL_INTERVAL_MS * 2);
    });
    expect(executionCalls()).toHaveLength(4);

    await view.unmount();
  });

  it('aborta la consulta en vuelo al perder foco sin desmontar y la reanuda al volver', async () => {
    const signals: AbortSignal[] = [];
    let callCount = 0;
    jest.mocked(api!).mockImplementation(async (path: string, init) => {
      if (path === '/health') return { status: 'ok' };
      if (path.startsWith('/lakes?')) {
        return { items: [], page: 1, page_size: 20, total: 0 };
      }
      if (path === `/executions/${jobId}`) {
        callCount += 1;
        const signal = init?.signal as AbortSignal;
        signals.push(signal);
        if (callCount === 1) {
          return await new Promise((_resolve, reject) => {
            signal.addEventListener('abort', () => {
              const abortError = new Error('Aborted');
              abortError.name = 'AbortError';
              reject(abortError);
            });
          });
        }
        return gatewayJobPayload('completed', '2026-12-04T06:01:00Z');
      }
      throw new Error(`Unexpected API path: ${path}`);
    });

    const view = await mountJobRoute();
    activeView = view;

    expect(await screen.findByText('Cargando trabajo…')).toBeTruthy();
    expect(executionCalls()).toHaveLength(1);
    expect(signals[0].aborted).toBe(false);

    await act(async () => {
      router.push({
        pathname: '/lakes/[id]/estimates',
        params: { id: mockLakeId, demo: '1' },
      });
    });
    await waitFor(() => {
      expect(store.getRouteInfo().pathname).toBe(
        `/lakes/${mockLakeId}/estimates`,
      );
      expect(signals[0].aborted).toBe(true);
    });

    await act(async () => {
      router.back();
    });
    await waitFor(() => {
      expect(store.getRouteInfo().pathname).toBe(`/scientific/jobs/${jobId}`);
    });
    expect(await screen.findByText('Estado: Completado')).toBeTruthy();
    expect(executionCalls()).toHaveLength(2);
    expect(signals[1].aborted).toBe(false);

    await view.unmount();
  });

  it('pausa el polling cuando la app pasa a segundo plano y actualiza al volver si sigue activo (omitiendo terminales)', async () => {
    jest.useFakeTimers();
    const responses = [
      gatewayJobPayload('queued', '2026-12-04T06:02:00Z'),
      gatewayJobPayload('completed', '2026-12-04T06:02:10Z'),
    ];
    let index = 0;
    jest.mocked(api!).mockImplementation(async (path: string) => {
      if (path === '/health') return { status: 'ok' };
      if (path === `/executions/${jobId}`) {
        const next = responses[Math.min(index, responses.length - 1)];
        index += 1;
        return next;
      }
      throw new Error(`Unexpected API path: ${path}`);
    });

    const view = await mountJobRoute();
    activeView = view;

    expect(await screen.findByText('Estado: En cola')).toBeTruthy();
    expect(executionCalls()).toHaveLength(1);

    await act(async () => {
      for (const notify of appStateListeners) notify('background');
    });
    await act(async () => {
      jest.advanceTimersByTime(SCIENTIFIC_JOB_POLL_INTERVAL_MS * 4);
    });
    expect(executionCalls()).toHaveLength(1);

    await act(async () => {
      for (const notify of appStateListeners) notify('active');
    });
    expect(await screen.findByText('Estado: Completado')).toBeTruthy();
    expect(executionCalls()).toHaveLength(2);

    // Ya terminal, otro ciclo background/active no vuelve a consultar.
    await act(async () => {
      for (const notify of appStateListeners) notify('background');
    });
    await act(async () => {
      for (const notify of appStateListeners) notify('active');
      jest.advanceTimersByTime(SCIENTIFIC_JOB_POLL_INTERVAL_MS * 2);
    });
    expect(executionCalls()).toHaveLength(2);

    await view.unmount();
  });

  it.each(['failed', 'cancelled'] as const)(
    'detiene el seguimiento al alcanzar estado terminal %s y no reconsulta al perder/recuperar foco',
    async (terminalStatus) => {
      jest.useFakeTimers();
      jest.mocked(api!).mockImplementation(async (path: string) => {
        if (path === '/health') return { status: 'ok' };
        if (path === `/executions/${jobId}`) {
          return gatewayJobPayload(terminalStatus, '2026-12-04T06:05:00Z');
        }
        throw new Error(`Unexpected API path: ${path}`);
      });

      const view = await mountJobRoute();
      activeView = view;

      expect(
        await screen.findByText(
          terminalStatus === 'failed' ? 'Estado: Fallido' : 'Estado: Cancelado',
        ),
      ).toBeTruthy();
      expect(executionCalls()).toHaveLength(1);

      await act(async () => {
        jest.advanceTimersByTime(SCIENTIFIC_JOB_POLL_INTERVAL_MS * 3);
        router.push({
          pathname: '/lakes/[id]/estimates',
          params: { id: mockLakeId, demo: '1' },
        });
      });
      await waitFor(() => {
        expect(store.getRouteInfo().pathname).toBe(
          `/lakes/${mockLakeId}/estimates`,
        );
      });
      await act(async () => {
        router.back();
      });
      await waitFor(() => {
        expect(store.getRouteInfo().pathname).toBe(`/scientific/jobs/${jobId}`);
      });
      await act(async () => {
        jest.advanceTimersByTime(SCIENTIFIC_JOB_POLL_INTERVAL_MS * 2);
      });

      expect(executionCalls()).toHaveLength(1);
      await view.unmount();
    },
  );
});
