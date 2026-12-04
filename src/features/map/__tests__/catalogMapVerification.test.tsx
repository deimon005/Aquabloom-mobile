import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import type { ReactElement } from 'react';
import { api } from '../../../infrastructure/http/api';
import { CatalogScreen } from '../../lakes/presentation/CatalogScreen';
import { LakeDetailScreen } from '../../lakes/presentation/LakeDetailScreen';
import {
  verifyLakePolygonForMapLibre,
  verifyPublishedCatalogAndPolygon,
  verifyPublishedCatalogForLake,
} from '../catalogMapVerification';
import { MapScreen } from '../presentation/MapScreen';

jest.mock('../../../infrastructure/http/api', () => ({ api: jest.fn() }));
jest.mock('../../scientific/application/useScientific', () => ({
  useEstimates: () => ({
    data: { items: [] },
    isPending: false,
    isError: false,
  }),
}));
jest.mock('../../auth/application/useCurrentUser', () => ({
  useCurrentUser: () => ({ user: null }),
}));
jest.mock('expo-router', () => ({
  Link: jest.requireActual('react-native').Text,
  router: { push: jest.fn() },
}));
jest.mock('@maplibre/maplibre-react-native', () => {
  const { View } = jest.requireActual('react-native');
  return {
    Map: View,
    Camera: (props: object) => <View testID="map-camera" {...props} />,
    GeoJSONSource: (props: object) => <View testID="map-source" {...props} />,
    Layer: (props: object) => <View testID="map-layer" {...props} />,
  };
});

// Synthetic fixtures aligned with the published aquabloom-sur OpenAPI contract.
// Used when the live Gateway is unreachable; never presented as production data.
const syntheticPanguipulliId = '55555555-5555-4555-8555-555555555555';
const syntheticPanguipulliCoordinates = [
  [
    [-72.15, -39.75],
    [-72.08, -39.75],
    [-72.08, -39.68],
    [-72.15, -39.68],
    [-72.15, -39.75],
  ],
];
const syntheticPanguipulliSummary = {
  id: syntheticPanguipulliId,
  name: 'Lago Panguipulli',
  region: 'Los Ríos',
  status: 'active',
  description: 'Fixture sintético preliminar del piloto Panguipulli.',
  stations_count: 0,
};
const syntheticPanguipulliList = {
  items: [syntheticPanguipulliSummary],
  page: 1,
  page_size: 20,
  total: 1,
};
const syntheticPanguipulliDetail = {
  ...syntheticPanguipulliSummary,
  geom: {
    type: 'Polygon',
    coordinates: syntheticPanguipulliCoordinates,
  },
  created_at: '2026-10-01T00:00:00Z',
  updated_at: '2026-10-01T00:00:00Z',
};

const request = api as jest.Mock;

async function mount(element: ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  return render(
    <QueryClientProvider client={client}>{element}</QueryClientProvider>,
  );
}

beforeEach(() => {
  request.mockReset();
  jest.mocked(router.push).mockReset();
});

describe('AQU-322 + AQU-323: contrato publicado del catálogo y polígono de Panguipulli en MapLibre', () => {
  it('verifica el contrato de listado, detalle, vértices y límites de cámara con el fixture sintético de Panguipulli', () => {
    const result = verifyPublishedCatalogAndPolygon(
      syntheticPanguipulliList,
      syntheticPanguipulliDetail,
    );

    expect(result.summary.id).toBe(syntheticPanguipulliId);
    expect(result.detail.id).toBe(syntheticPanguipulliId);
    expect(result.geometryType).toBe('Polygon');
    expect(result.ringCount).toBe(1);
    expect(result.vertexCount).toBe(5);
    expect(result.feature.geometry.coordinates).toEqual(
      syntheticPanguipulliCoordinates,
    );
    expect(result.bounds).toEqual([-72.15, -39.75, -72.08, -39.68]);
    expect(result.cameraPadding).toEqual({
      top: 40,
      bottom: 40,
      left: 40,
      right: 40,
    });
    expect(result.cameraDurationMs).toBe(500);
  });

  it('conserva huecos y MultiPolygon al verificar geometrías complejas del catálogo', () => {
    const outerRing = [
      [-72.2, -39.78],
      [-72.05, -39.78],
      [-72.05, -39.65],
      [-72.2, -39.65],
      [-72.2, -39.78],
    ];
    const holeRing = [
      [-72.14, -39.73],
      [-72.11, -39.73],
      [-72.11, -39.7],
      [-72.14, -39.7],
      [-72.14, -39.73],
    ];
    const islandRing = [
      [-72.03, -39.72],
      [-72.01, -39.72],
      [-72.01, -39.7],
      [-72.03, -39.72],
    ];
    const multiPolygonDetail = {
      ...syntheticPanguipulliDetail,
      geom: {
        type: 'MultiPolygon',
        coordinates: [[outerRing, holeRing], [islandRing]],
      },
    };

    const verification = verifyLakePolygonForMapLibre(multiPolygonDetail);
    expect(verification.geometryType).toBe('MultiPolygon');
    expect(verification.ringCount).toBe(3);
    expect(verification.vertexCount).toBe(14);
    expect(verification.feature.geometry.coordinates).toEqual(
      multiPolygonDetail.geom.coordinates,
    );
    expect(verification.bounds).toEqual([-72.2, -39.78, -72.01, -39.65]);
  });

  it('rechaza ausencias, ambigüedades, UUID distintos y geometrías inválidas', () => {
    expect(() =>
      verifyPublishedCatalogForLake(
        { items: [], page: 1, page_size: 20, total: 0 },
        syntheticPanguipulliDetail,
      ),
    ).toThrow(/No se encontró el lago esperado/);

    expect(() =>
      verifyPublishedCatalogForLake(
        {
          items: [
            syntheticPanguipulliSummary,
            {
              ...syntheticPanguipulliSummary,
              id: '66666666-6666-4666-8666-666666666666',
              name: 'Lago Panguipulli Norte',
            },
          ],
          page: 1,
          page_size: 20,
          total: 2,
        },
        syntheticPanguipulliDetail,
      ),
    ).toThrow(/coincidencias ambiguas/);

    expect(() =>
      verifyPublishedCatalogForLake(syntheticPanguipulliList, {
        ...syntheticPanguipulliDetail,
        id: '77777777-7777-4777-8777-777777777777',
      }),
    ).toThrow(/otro lago/);

    expect(() =>
      verifyLakePolygonForMapLibre({
        ...syntheticPanguipulliDetail,
        geom: {
          type: 'Polygon',
          coordinates: [
            [
              [-72.15, -39.75],
              [-72.08, -39.75],
              [-72.08, -39.68],
              [-72.15, -39.68],
            ],
          ],
        },
      }),
    ).toThrow(/no es un GeoJSON Polygon\/MultiPolygon válido/);
  });

  it('busca Panguipulli en el catálogo y navega con su UUID hacia la ficha de detalle', async () => {
    request.mockImplementation(async (path: string) => {
      if (path.startsWith('/lakes?')) return syntheticPanguipulliList;
      throw new Error(`Ruta inesperada: ${path}`);
    });

    await mount(<CatalogScreen />);
    await fireEvent.changeText(
      screen.getByLabelText('Nombre del lago'),
      'Panguipulli',
    );
    await fireEvent.press(
      screen.getByRole('button', { name: 'Aplicar filtros' }),
    );

    expect(await screen.findByText('Lago Panguipulli')).toBeTruthy();
    expect(request).toHaveBeenCalledWith(
      '/lakes?text=Panguipulli&page=1&limit=20',
      expect.anything(),
    );
    await fireEvent.press(
      screen.getByRole('button', {
        name: 'Ver detalle de Lago Panguipulli, Los Ríos',
      }),
    );
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/lakes/[id]',
      params: { id: syntheticPanguipulliId },
    });
  });

  it('muestra la ficha de detalle de Panguipulli y el estado vacío de estaciones', async () => {
    request.mockImplementation(async (path: string) => {
      if (path === `/lakes/${syntheticPanguipulliId}`) {
        return syntheticPanguipulliDetail;
      }
      if (path === `/lakes/${syntheticPanguipulliId}/stations`) return [];
      throw new Error(`Ruta inesperada: ${path}`);
    });

    await mount(<LakeDetailScreen id={syntheticPanguipulliId} />);
    expect(await screen.findByText('Lago Panguipulli')).toBeTruthy();
    expect(screen.getByText('Región: Los Ríos')).toBeTruthy();
    expect(screen.getByText('Estado: active')).toBeTruthy();
    expect(
      await screen.findByText(
        'No hay estaciones de monitoreo registradas para Lago Panguipulli.',
      ),
    ).toBeTruthy();
  });

  it('carga el polígono de Panguipulli en MapScreen y encuadra la cámara de MapLibre con los límites exactos', async () => {
    request.mockImplementation(async (path: string) => {
      if (path.startsWith('/lakes?')) return syntheticPanguipulliList;
      if (path === `/lakes/${syntheticPanguipulliId}`) {
        return syntheticPanguipulliDetail;
      }
      if (path === `/lakes/${syntheticPanguipulliId}/stations`) return [];
      throw new Error(`Ruta inesperada: ${path}`);
    });

    await mount(<MapScreen />);
    const selectLakeButton = await screen.findByLabelText(
      'Mostrar Lago Panguipulli en el mapa',
    );
    await fireEvent.press(selectLakeButton);

    expect(
      await screen.findByText('0 estaciones con ubicación disponible'),
    ).toBeTruthy();
    const lakeSource = screen
      .getAllByTestId('map-source')
      .find((source) => source.props.id === 'selected-lake');
    expect(lakeSource?.props.data).toEqual({
      type: 'Feature',
      id: syntheticPanguipulliId,
      properties: { id: syntheticPanguipulliId, name: 'Lago Panguipulli' },
      geometry: {
        type: 'Polygon',
        coordinates: syntheticPanguipulliCoordinates,
      },
    });
    const camera = screen.getByTestId('map-camera');
    expect(camera.props.bounds).toEqual([-72.15, -39.75, -72.08, -39.68]);
    expect(camera.props.padding).toEqual({
      top: 40,
      bottom: 40,
      left: 40,
      right: 40,
    });
  });
});
