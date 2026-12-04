import 'expo-router/build/testing-library/mocks';
import * as SecureStore from 'expo-secure-store';
import { createClient } from '@supabase/supabase-js';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import { AppState, Platform, type AppStateStatus } from 'react-native';
import { ExpoRoot } from 'expo-router';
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
import { createGatewayAuthClient } from '../../../infrastructure/auth/gatewayAuth';
import { sessionStorage } from '../../../infrastructure/auth/sessionStorage';
import type { AppAuthClient } from '../../../infrastructure/auth/authClient';
import { observationStore } from '../../observations/data/observationStore';
import { setCatalogIdentity } from '../../offline/data/catalogCache';
import { sessionFor } from './authFixture';

let mockActiveAuthClient: AppAuthClient | null = null;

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
jest.mock('../../observations/data/captureServices', () => ({
  captureServices: {
    cameraPermission: jest.fn(),
    takePhoto: jest.fn(),
    captureLocation: jest.fn(),
  },
}));
jest.mock('../../observations/data/photoPersistence', () => ({
  photoPersistence: {
    prepare: jest.fn(),
    removeCreated: jest.fn(),
    removeDraft: jest.fn(),
  },
}));
jest.mock('../../observations/data/observationStore', () => ({
  observationStore: {
    durability: 'device',
    latest: jest.fn(),
    save: jest.fn(),
    list: jest.fn(),
    remove: jest.fn(),
  },
}));
jest.mock('../../../config/env', () => {
  const apiUrl = 'https://gateway.example.test/api/v1';
  return {
    env: { apiUrl },
    environment: { success: true, data: { apiUrl } },
  };
});
jest.mock('../../../infrastructure/auth/authClient', () => ({
  get authClient() {
    return mockActiveAuthClient;
  },
}));

const mockLakeId = '11111111-1111-4111-8111-111111111111';
const mockLakePayload = {
  id: mockLakeId,
  name: 'Lago Panguipulli',
  region: 'Los Ríos',
  status: 'active',
  description: 'Lago monitoreado para pruebas defensivas.',
  geom: {},
  created_at: '2026-11-01T00:00:00Z',
  updated_at: '2026-11-01T00:00:00Z',
};

jest.mock('../../../infrastructure/http/api', () => ({
  api: jest.fn(async (path: string) => {
    if (path === '/health') return { status: 'ok' };
    if (path === `/lakes/${mockLakeId}`) return mockLakePayload;
    if (path === `/lakes/${mockLakeId}/stations`) return [];
    if (path.startsWith('/lakes?')) {
      return { items: [mockLakePayload], page: 1, page_size: 20, total: 1 };
    }
    throw new Error(`Unexpected API path: ${path}`);
  }),
}));

const lakeId = mockLakeId;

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

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function gatewaySessionPayload(
  overrides: Partial<{
    access_token: string;
    refresh_token: string;
    expires_in: number;
    email: string;
    id: string;
  }> = {},
) {
  return {
    access_token: overrides.access_token ?? 'gw-access-1',
    refresh_token: overrides.refresh_token ?? 'gw-refresh-1',
    token_type: 'bearer',
    expires_in: overrides.expires_in ?? 300,
    mfa_required: false,
    user: {
      id: overrides.id ?? '33333333-3333-4333-8333-333333333333',
      email: overrides.email ?? 'investigadora@example.test',
      app_metadata: { role: 'researcher', auth_provider: 'gateway' },
    },
  };
}

async function mountRouter(initialUrl: string) {
  process.env.EXPO_ROUTER_IMPORT_MODE = 'sync';
  const context = getMockContext(appRoutes);
  return render(
    <ExpoRoot
      context={context}
      location={new URL(initialUrl, 'http://localhost')}
    />,
  );
}

async function submitLoginForm(
  email = 'investigadora@example.test',
  password = 'secret-password',
) {
  await fireEvent.changeText(
    await screen.findByLabelText('Correo electrónico'),
    email,
  );
  await fireEvent.changeText(screen.getByLabelText('Contraseña'), password);
  await fireEvent.press(screen.getByRole('button', { name: 'Iniciar sesión' }));
}

describe('AQU-314 defensive session expiry, guard, return, and re-authentication integration', () => {
  const secureValues = new Map<string, string>();
  const originalPlatform = Platform.OS;
  const originalAppState = AppState.currentState;
  const appStateListeners = new Set<(state: AppStateStatus) => void>();

  beforeEach(() => {
    mockActiveAuthClient = null;
    secureValues.clear();
    appStateListeners.clear();
    AppState.currentState = 'active';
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
    jest
      .spyOn(SecureStore, 'getItemAsync')
      .mockImplementation(async (key) => secureValues.get(key) ?? null);
    jest
      .spyOn(SecureStore, 'setItemAsync')
      .mockImplementation(async (key, value) => {
        secureValues.set(key, value);
      });
    jest
      .spyOn(SecureStore, 'deleteItemAsync')
      .mockImplementation(async (key) => {
        secureValues.delete(key);
      });
    jest
      .mocked(observationStore.latest)
      .mockReset()
      .mockResolvedValue({
        version: 1,
        id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        ownerId: '33333333-3333-4333-8333-333333333333',
        apiScope: 'https://gateway.example.test/api/v1',
        lakeName: 'Lago Panguipulli',
        values: {
          lakeId,
          observedAt: '2026-11-15T12:00:00Z',
          note: 'Borrador privado de terreno',
          photoUri: null,
          location: null,
        },
        savedAt: '2026-11-15T12:05:00Z',
        status: 'pending_send',
      });
    jest.mocked(observationStore.list).mockReset().mockResolvedValue([]);
    jest.mocked(observationStore.save).mockReset().mockResolvedValue();
    jest.mocked(observationStore.remove).mockReset().mockResolvedValue();
  });

  afterEach(async () => {
    await mockActiveAuthClient?.auth.stopAutoRefresh();
    mockActiveAuthClient = null;
    AppState.currentState = originalAppState;
    Object.defineProperty(Platform, 'OS', {
      configurable: true,
      value: originalPlatform,
    });
    await cleanup();
    jest.useRealTimers();
    jest.restoreAllMocks();
    setCatalogIdentity(null);
  });

  it('guards private observations on rejected Gateway refresh, redirects with returnTo, and resumes observations after re-authentication (native)', async () => {
    let clock = 1_700_000_000_000;
    let loginCount = 0;
    const authTransport = jest.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === 'https://gateway.example.test/auth/login') {
        loginCount += 1;
        return jsonResponse(
          gatewaySessionPayload({
            access_token: `gw-access-${loginCount}`,
            refresh_token: `gw-refresh-${loginCount}`,
            expires_in: 300,
          }),
        );
      }
      if (url === 'https://gateway.example.test/auth/refresh') {
        return jsonResponse(
          {
            error: 'Unauthorized',
            message: 'Refresh token expired or revoked',
            details: { code: 'INVALID_CREDENTIALS' },
          },
          401,
        );
      }
      throw new Error(`Unexpected auth request: ${url}`);
    });

    mockActiveAuthClient = createGatewayAuthClient({
      baseUrl: 'https://gateway.example.test/api/v1',
      storage: sessionStorage,
      persistSession: true,
      fetcher: authTransport,
      now: () => clock,
    });

    const view = await mountRouter(`/lakes/${lakeId}/observations`);

    // 1. Anonymous entry to private observation route is guarded and redirected to /login?returnTo=...
    await waitFor(() => {
      expect(store.getRouteInfo().pathname).toBe('/login');
    });
    expect(store.getRouteInfo().params).toEqual({
      returnTo: `/lakes/${lakeId}/observations`,
    });
    expect(
      screen.queryByDisplayValue('Borrador privado de terreno'),
    ).toBeNull();
    expect(screen.queryByLabelText('Nota de terreno')).toBeNull();
    expect(observationStore.latest).not.toHaveBeenCalled();

    // 2. First authentication resumes the requested observation screen and loads private draft
    await submitLoginForm();
    expect(
      await screen.findByDisplayValue('Borrador privado de terreno'),
    ).toBeTruthy();
    expect(store.getRouteInfo().pathname).toBe(`/lakes/${lakeId}/observations`);
    expect(secureValues.size).toBe(1);

    // 3. Session expires while away/returning to foreground; server rejects renewal with 401
    await act(async () => {
      for (const notify of appStateListeners) notify('background');
    });
    clock += 360 * 1000;
    await act(async () => {
      for (const notify of appStateListeners) notify('active');
    });

    // Private content must be unmounted and hidden immediately while signed out
    await waitFor(() => {
      expect(store.getRouteInfo().pathname).toBe('/login');
    });
    expect(store.getRouteInfo().params).toEqual({
      returnTo: `/lakes/${lakeId}/observations`,
    });
    expect(
      screen.queryByDisplayValue('Borrador privado de terreno'),
    ).toBeNull();
    expect(screen.queryByLabelText('Nota de terreno')).toBeNull();
    expect(secureValues.size).toBe(0);
    expect(
      (await mockActiveAuthClient.auth.getSession()).data.session,
    ).toBeNull();

    // 4. Re-authenticating returns to the exact same observation route and restores private content
    await submitLoginForm();
    expect(
      await screen.findByDisplayValue('Borrador privado de terreno'),
    ).toBeTruthy();
    expect(store.getRouteInfo().pathname).toBe(`/lakes/${lakeId}/observations`);
    expect(authTransport.mock.calls.map(([url]) => String(url))).toEqual([
      'https://gateway.example.test/auth/login',
      'https://gateway.example.test/auth/refresh',
      'https://gateway.example.test/auth/login',
    ]);

    await view.unmount();
  });

  it('guards private content on cold reopen with an expired Supabase session whose refresh fails, then resumes observations after re-login', async () => {
    const expiredSession = {
      ...sessionFor(
        '33333333-3333-4333-8333-333333333333',
        'supabase-user@example.test',
      ),
      expires_in: 1,
      expires_at: Math.floor(Date.now() / 1000) - 120,
    };

    const seedClient = createClient(
      'https://supabase.example.test',
      'sb_publishable_test',
      {
        auth: {
          storage: sessionStorage,
          persistSession: true,
          autoRefreshToken: false,
          detectSessionInUrl: false,
        },
        global: {
          fetch: async () => jsonResponse(sessionFor()),
        },
      },
    );
    await seedClient.auth.signInWithPassword({
      email: 'supabase-user@example.test',
      password: 'secret-password',
    });
    await seedClient.auth.dispose();
    for (const [key] of secureValues) {
      secureValues.set(key, JSON.stringify(expiredSession));
    }

    const supabaseTransport = jest.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/token?grant_type=refresh_token')) {
        return jsonResponse(
          {
            code: 'refresh_token_not_found',
            msg: 'Invalid Refresh Token: Refresh Token Not Found',
          },
          400,
        );
      }
      if (url.includes('/token?grant_type=password')) {
        return jsonResponse(
          sessionFor(
            '33333333-3333-4333-8333-333333333333',
            'supabase-user@example.test',
          ),
        );
      }
      throw new Error(`Unexpected Supabase auth request: ${url}`);
    });

    mockActiveAuthClient = createClient(
      'https://supabase.example.test',
      'sb_publishable_test',
      {
        auth: {
          storage: sessionStorage,
          persistSession: true,
          autoRefreshToken: false,
          detectSessionInUrl: false,
        },
        global: { fetch: supabaseTransport },
      },
    );

    const view = await mountRouter(`/lakes/${lakeId}/observations`);

    // Never exposes observation draft during expired-session check or after rejected refresh
    expect(
      screen.queryByDisplayValue('Borrador privado de terreno'),
    ).toBeNull();
    await waitFor(() => {
      expect(store.getRouteInfo().pathname).toBe('/login');
    });
    expect(store.getRouteInfo().params).toEqual({
      returnTo: `/lakes/${lakeId}/observations`,
    });
    expect(
      screen.queryByDisplayValue('Borrador privado de terreno'),
    ).toBeNull();
    expect(observationStore.latest).not.toHaveBeenCalled();

    // Re-authenticate via Supabase password grant and resume the requested observation screen
    await submitLoginForm('supabase-user@example.test', 'secret-password');
    expect(
      await screen.findByDisplayValue('Borrador privado de terreno'),
    ).toBeTruthy();
    expect(store.getRouteInfo().pathname).toBe(`/lakes/${lakeId}/observations`);

    await view.unmount();
  });

  it.each([
    'https://evil.example/lakes/11111111-1111-4111-8111-111111111111/observations',
    '//evil.example/profile',
    '/lakes/not-a-uuid/observations',
  ])(
    'rejects untrusted or invalid returnTo (%s) after re-authentication and falls back to home',
    async (untrustedReturnTo) => {
      mockActiveAuthClient = createGatewayAuthClient({
        baseUrl: 'https://gateway.example.test/api/v1',
        persistSession: false,
        fetcher: async () => jsonResponse(gatewaySessionPayload()),
      });

      const view = await mountRouter(
        `/login?returnTo=${encodeURIComponent(untrustedReturnTo)}`,
      );
      await submitLoginForm();

      await waitFor(() => {
        expect(store.getRouteInfo().pathname).toBe('/');
      });
      expect(await screen.findByText('Panel general')).toBeTruthy();

      await view.unmount();
    },
  );
});
