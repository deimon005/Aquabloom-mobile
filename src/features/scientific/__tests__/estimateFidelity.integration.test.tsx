import type { PropsWithChildren, Ref } from 'react';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import { onlineManager, QueryClientProvider } from '@tanstack/react-query';
import { createHttpClient } from '../../../infrastructure/http/http';
import * as apiModule from '../../../infrastructure/http/api';
import { createAppQueryClient } from '../../../providers/AppProviders';
import { AuthProvider } from '../../auth/application/AuthProvider';
import { authFixture, sessionFor } from '../../auth/__tests__/authFixture';
import * as catalogCacheModule from '../../offline/data/catalogCache';
import { MapScreen } from '../../map/presentation/MapScreen';
import { EstimatesScreen } from '../presentation/EstimatesScreen';
import { EstimateScreen } from '../presentation/EstimateScreen';

jest.mock('@maplibre/maplibre-react-native', () => {
  const React = jest.requireActual('react');
  const { View } = jest.requireActual('react-native');
  return {
    Map: View,
    Camera: ({ ref, ...props }: { ref?: Ref<unknown> }) => {
      React.useImperativeHandle(ref, () => ({
        fitBounds: jest.fn(),
        easeTo: jest.fn(),
      }));
      return <View testID="map-camera" {...props} />;
    },
    GeoJSONSource: (props: object) => <View testID="map-source" {...props} />,
    Layer: (props: object) => <View testID="map-layer" {...props} />,
  };
});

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
jest.mock('../../../config/androidQa', () => ({
  androidQa: false,
}));

jest.mock('../../offline/data/catalogCache', () => {
  let identity: string | null = null;
  let generation = 1;
  const store = new Map<string, { data: unknown; savedAt: number }>();
  const catalogCache = {
    store,
    version: () => generation,
    now: () => Date.UTC(2026, 11, 4, 15),
    read: jest.fn(async (scope: string, key: string) => {
      return store.get(`${scope}::${key}`) ?? null;
    }),
    write: jest.fn(async (scope: string, key: string, data: unknown) => {
      store.set(`${scope}::${key}`, {
        data,
        savedAt: Date.UTC(2026, 11, 4, 15),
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
    cachedCatalog: (
      jest.requireActual(
        '../../offline/data/catalogCache',
      ) as typeof import('../../offline/data/catalogCache')
    ).cachedCatalog,
    __resetMockIdentity: () => {
      identity = null;
      generation = 1;
      store.clear();
    },
  };
});

const LAGUNA_NORTE_LAKE_ID = '083fa46b-b996-5dbc-9a31-57cbabe64835';
const ESTIMATE_MIXED_CASE_UUID = '0A4BD6D3-425B-581F-9C3E-6217F9B26032';
const ESTIMATE_ZERO_UUID = '11111111-2222-4333-8444-555555555555';
const ESTIMATE_NO_COORDS_UUID = '22222222-3333-4444-8555-666666666666';

const lagunaNorteSummary = {
  id: LAGUNA_NORTE_LAKE_ID,
  name: 'Demo APK - Laguna Norte',
  region: 'La Araucanía',
  status: 'active',
  description: 'Lago SINTÉTICO para la demo de la APK.',
  stations_count: 2,
};

const lagunaNorteDetail = {
  ...lagunaNorteSummary,
  geom: {
    type: 'Polygon',
    coordinates: [
      [
        [-72.62, -38.71],
        [-72.56, -38.71],
        [-72.56, -38.68],
        [-72.62, -38.68],
        [-72.62, -38.71],
      ],
    ],
  },
  created_at: '2026-11-15T12:00:00Z',
  updated_at: '2026-11-15T12:00:00Z',
};

const gatewayEstimatesFixture = {
  items: [
    {
      id: ESTIMATE_MIXED_CASE_UUID,
      lake_id: LAGUNA_NORTE_LAKE_ID.toUpperCase(),
      point_id: 'DEMO-N-02',
      latitude: -38.695,
      longitude: -72.59,
      value: 11.8,
      unit: 'ug/L',
      variable: 'chl_a',
      observed_at: '2026-11-15T14:00:00+00:00',
      status: 'experimental',
      scene_id: null,
      model_id: 'baseline-rf',
      model_version: '1.0.0',
      dataset_id: 'ds-demo',
      dataset_version: '2026.11',
      warnings: [],
      source: null,
      processing_version: null,
    },
    {
      id: ESTIMATE_ZERO_UUID,
      lake_id: LAGUNA_NORTE_LAKE_ID,
      point_id: 'DEMO-ZERO-01',
      latitude: 0,
      longitude: 0,
      value: 0,
      unit: 'mg/m³',
      variable: 'chlorophyll-a',
      observed_at: '2026-11-15T14:00:00+00:00',
      status: 'experimental',
      warnings: [],
    },
    {
      id: ESTIMATE_NO_COORDS_UUID,
      lake_id: LAGUNA_NORTE_LAKE_ID,
      point_id: 'DEMO-SIN-COORD',
      latitude: null,
      longitude: null,
      value: 2.35,
      unit: 'ug/L',
      variable: 'chl_a',
      observed_at: '2026-11-15T14:00:00+00:00',
      status: 'experimental',
      warnings: [],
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

describe('AQU-346 · Fidelidad de UUID, coordenadas, valor y unidad entre Gateway, marcador y ficha', () => {
  const originalApiDescriptor = Object.getOwnPropertyDescriptor(
    apiModule,
    'api',
  );
  const clients: ReturnType<typeof createAppQueryClient>[] = [];
  let mockFetcher: jest.Mock;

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
    onlineManager.setOnline(true);
    mockFetcher = jest.fn(async (url: string) => {
      const path = new URL(url).pathname;
      if (path === '/api/v1/lakes') {
        return jsonResponse({
          items: [lagunaNorteSummary],
          page: 1,
          page_size: 20,
          total: 1,
        });
      }
      if (path === `/api/v1/lakes/${LAGUNA_NORTE_LAKE_ID}`) {
        return jsonResponse(lagunaNorteDetail);
      }
      if (path === `/api/v1/lakes/${LAGUNA_NORTE_LAKE_ID}/stations`) {
        return jsonResponse([]);
      }
      if (path === `/api/v1/lakes/${LAGUNA_NORTE_LAKE_ID}/estimates`) {
        return jsonResponse(gatewayEstimatesFixture);
      }
      return jsonResponse({ error: 'Not found' }, 404);
    });

    (
      catalogCacheModule as unknown as { __resetMockIdentity: () => void }
    ).__resetMockIdentity();

    Object.defineProperty(apiModule, 'api', {
      configurable: true,
      value: createHttpClient(
        'https://gateway.synthetic.test/api/v1',
        async () => 'synthetic-token',
        mockFetcher as unknown as typeof fetch,
      ),
    });
  });

  afterEach(async () => {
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
  });

  it('preserva UUID, coordenadas, valor y unidad exactos desde Gateway HTTP hacia marcador, ficha de mapa, lista y detalle trazable (incluyendo offline)', async () => {
    const queryClient = createMountedClient();
    const auth = authFixture(
      sessionFor('account-authorized', 'authorized@example.test'),
    );
    const wrapper = makeAuthWrapper(auth.client, queryClient);

    // 1. Flujo de mapa: Gateway HTTP -> GeoJSONSource (marcador) -> EstimateInfoSheet (ficha del mapa)
    const view = await render(<MapScreen />, { wrapper });

    const lakeButton = await screen.findByLabelText(
      'Mostrar Demo APK - Laguna Norte en el mapa',
    );
    await fireEvent.press(lakeButton);

    await waitFor(() =>
      expect(
        screen.getByText('2 estimaciones con coordenadas válidas'),
      ).toBeTruthy(),
    );

    const estimatesSource = screen
      .getAllByTestId('map-source')
      .find((source) => source.props.id === 'estimates');
    expect(estimatesSource).toBeTruthy();

    const markerFeatures = estimatesSource!.props.data.features;
    expect(markerFeatures).toHaveLength(2);
    expect(markerFeatures[0]).toMatchObject({
      id: ESTIMATE_MIXED_CASE_UUID,
      properties: {
        id: ESTIMATE_MIXED_CASE_UUID,
        pointId: 'DEMO-N-02',
      },
      geometry: {
        type: 'Point',
        coordinates: [-72.59, -38.695],
      },
    });
    expect(markerFeatures[1]).toMatchObject({
      id: ESTIMATE_ZERO_UUID,
      properties: {
        id: ESTIMATE_ZERO_UUID,
        pointId: 'DEMO-ZERO-01',
      },
      geometry: {
        type: 'Point',
        coordinates: [0, 0],
      },
    });

    // Tocar el marcador de mapa (simula evento nativo con UUID en minúsculas desde MapLibre)
    await fireEvent(estimatesSource!, 'onPress', {
      stopPropagation: jest.fn(),
      nativeEvent: {
        features: [
          { properties: { id: ESTIMATE_MIXED_CASE_UUID.toLowerCase() } },
        ],
      },
    });

    expect(screen.getByText('Estimación DEMO-N-02')).toBeTruthy();
    expect(
      screen.getByText(`Identificador: ${ESTIMATE_MIXED_CASE_UUID}`),
    ).toBeTruthy();
    expect(screen.getByText('Coordenadas: -38.695, -72.59')).toBeTruthy();
    expect(screen.getByText('Resultado: 11.8 ug/L · chl_a')).toBeTruthy();
    expect(
      screen.getByLabelText('Ver detalle de estimación DEMO-N-02').props.href,
    ).toEqual({
      pathname: '/lakes/[id]/estimates/[estimateId]',
      params: {
        id: LAGUNA_NORTE_LAKE_ID.toUpperCase(),
        estimateId: ESTIMATE_MIXED_CASE_UUID,
      },
    });

    // Selección accesible desde MapScreen para estimación válida con coordenadas (0, 0) y valor 0;
    // la estimación sin coordenadas (DEMO-SIN-COORD) no expone botón de mapa.
    expect(
      screen.queryByRole('button', {
        name: 'Seleccionar estimación DEMO-SIN-COORD',
      }),
    ).toBeNull();
    await fireEvent.press(
      screen.getByRole('button', {
        name: 'Seleccionar estimación DEMO-ZERO-01',
      }),
    );
    expect(screen.getByText('Estimación DEMO-ZERO-01')).toBeTruthy();
    expect(
      screen.getByText(`Identificador: ${ESTIMATE_ZERO_UUID}`),
    ).toBeTruthy();
    expect(screen.getByText('Coordenadas: 0, 0')).toBeTruthy();
    expect(screen.getByText('Resultado: 0 mg/m³ · chlorophyll-a')).toBeTruthy();

    // 2. Flujo de lista científica: preserva los 3 resultados (con y sin coordenadas) y valores 0
    await view.rerender(<EstimatesScreen lakeId={LAGUNA_NORTE_LAKE_ID} />);

    expect(
      await screen.findByText(`Identificador: ${ESTIMATE_MIXED_CASE_UUID}`),
    ).toBeTruthy();
    expect(screen.getByText('Coordenadas: -38.695, -72.59')).toBeTruthy();
    expect(screen.getByText('Valor: 11.8 ug/L')).toBeTruthy();

    expect(
      screen.getByText(`Identificador: ${ESTIMATE_ZERO_UUID}`),
    ).toBeTruthy();
    expect(screen.getByText('Coordenadas: 0, 0')).toBeTruthy();
    expect(screen.getByText('Valor: 0 mg/m³')).toBeTruthy();

    expect(
      screen.getByText(`Identificador: ${ESTIMATE_NO_COORDS_UUID}`),
    ).toBeTruthy();
    expect(screen.getByText('Valor: 2.35 ug/L')).toBeTruthy();
    expect(
      screen.getByText('Sin coordenadas para mostrar en el mapa.'),
    ).toBeTruthy();

    // 3. Flujo de ficha trazable (EstimateScreen / EstimateDetail) sin conexión desde caché SQLite
    await act(async () => {
      onlineManager.setOnline(false);
    });
    const fetchCallsBeforeOffline = mockFetcher.mock.calls.length;

    await view.rerender(
      <EstimateScreen
        lakeId={LAGUNA_NORTE_LAKE_ID}
        estimateId={ESTIMATE_MIXED_CASE_UUID.toLowerCase()}
      />,
    );

    expect(
      await screen.findByText(`Resultado: ${ESTIMATE_MIXED_CASE_UUID}`),
    ).toBeTruthy();
    expect(
      screen.getByText(`Lago: ${LAGUNA_NORTE_LAKE_ID.toUpperCase()}`),
    ).toBeTruthy();
    expect(screen.getByText('Punto o estación: DEMO-N-02')).toBeTruthy();
    expect(screen.getByText('Coordenadas: -38.695, -72.59')).toBeTruthy();
    expect(screen.getByText('Variable: chl_a')).toBeTruthy();
    expect(screen.getByText('Valor: 11.8')).toBeTruthy();
    expect(screen.getByText('Unidad: ug/L')).toBeTruthy();
    expect(mockFetcher.mock.calls.length).toBe(fetchCallsBeforeOffline);

    // 4. Ficha trazable para resultado sin coordenadas: no inventa (0,0)
    await view.rerender(
      <EstimateScreen
        lakeId={LAGUNA_NORTE_LAKE_ID}
        estimateId={ESTIMATE_NO_COORDS_UUID}
      />,
    );

    expect(
      await screen.findByText(`Resultado: ${ESTIMATE_NO_COORDS_UUID}`),
    ).toBeTruthy();
    expect(screen.getByText('Coordenadas: No informadas')).toBeTruthy();
    expect(screen.getByText('Valor: 2.35')).toBeTruthy();
    expect(screen.getByText('Unidad: ug/L')).toBeTruthy();

    await view.unmount();
  });
});
