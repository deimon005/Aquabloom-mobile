import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { ApiError } from '../../../infrastructure/http/http';
import { MapScreen } from '../presentation/MapScreen';
import { LakeMap } from '../presentation/LakeMap';
import { useLakes } from '../../lakes/application/useLakes';
import { useLakeDetail } from '../../lakes/application/useLakeDetail';
import { useStations } from '../../lakes/application/useStations';
import { useCurrentUser } from '../../auth/application/useCurrentUser';
import { useEstimates } from '../../scientific/application/useScientific';
import { scientificSource } from '../../scientific/application/scientificSource';
import { lake, station } from '../../lakes/__tests__/fixtures';

jest.mock('../presentation/LakeMap', () => ({ LakeMap: jest.fn(() => null) }));
jest.mock('../../lakes/application/useLakes');
jest.mock('../../lakes/application/useLakeDetail');
jest.mock('../../lakes/application/useStations');
jest.mock('../../auth/application/useCurrentUser');
jest.mock('../../scientific/application/useScientific');
jest.mock('../../scientific/application/scientificSource', () => ({
  scientificSource: jest.fn(() => 'live'),
}));
jest.mock('expo-router', () => ({
  Link: jest.requireActual('react-native').Text,
}));
const validLake = {
  ...lake,
  geom: {
    type: 'Polygon',
    coordinates: [
      [
        [-72, -39],
        [-71, -39],
        [-71, -38],
        [-72, -39],
      ],
    ],
  },
};
const latestMap = () => jest.mocked(LakeMap).mock.calls.at(-1)![0];
beforeEach(() => {
  jest.mocked(scientificSource).mockReturnValue('live');
  jest.mocked(useCurrentUser).mockReturnValue({
    user: { id: 'franco' },
  } as unknown as ReturnType<typeof useCurrentUser>);
  jest.mocked(useEstimates).mockReturnValue({
    data: {
      items: [],
      model_status: 'experimental',
      scope: 'historical_dataset_points',
    },
    isPending: false,
    isError: false,
  } as unknown as ReturnType<typeof useEstimates>);
  jest.mocked(useStations).mockReturnValue({
    data: [],
    isPending: false,
    isError: false,
  } as unknown as ReturnType<typeof useStations>);
  jest.mocked(useLakes).mockReturnValue({
    data: { items: [lake], total: 21 },
    isPending: false,
    isError: false,
    isFetching: false,
  } as unknown as ReturnType<typeof useLakes>);
  jest.mocked(useLakeDetail).mockImplementation(
    (id) =>
      ({
        data: id ? validLake : undefined,
        isPending: false,
        isError: false,
      }) as unknown as ReturnType<typeof useLakeDetail>,
  );
});
it('passes coordinate-bearing estimates as map points separate from stations and supports satellite opt-in', async () => {
  jest.mocked(useEstimates).mockReturnValue({
    data: {
      items: [
        {
          id: '22222222-2222-4222-8222-222222222222',
          lake_id: lake.id,
          point_id: 'P-01',
          latitude: -39.3,
          longitude: -72.1,
          value: 4.2,
          unit: 'mg/m³',
          variable: 'chlorophyll-a',
          observed_at: '2026-10-14T12:30:00Z',
          status: 'experimental',
          source: 'satellite_acquisition',
          processing_version: 'proc-1.0',
          warnings: [],
        },
      ],
      model_status: 'experimental',
      scope: 'historical_and_satellite_points',
    },
    isPending: false,
    isError: false,
  } as unknown as ReturnType<typeof useEstimates>);
  await render(<MapScreen />);
  await fireEvent.press(
    screen.getByLabelText(`Mostrar ${lake.name} en el mapa`),
  );
  expect(useEstimates).toHaveBeenLastCalledWith(lake.id, 'live', {
    includeSatellite: false,
  });
  await fireEvent.press(screen.getByText('Incluir estimaciones satelitales'));
  expect(useEstimates).toHaveBeenLastCalledWith(lake.id, 'live', {
    includeSatellite: true,
  });
  expect(latestMap().estimates?.features[0].properties.id).toBe(
    '22222222-2222-4222-8222-222222222222',
  );
  expect(latestMap().estimates?.features[0].geometry.coordinates).toEqual([
    -72.1, -39.3,
  ]);
  expect(latestMap().stations?.features).toEqual([]);
  expect(
    screen.getByText('1 estimaciones con coordenadas válidas'),
  ).toBeTruthy();
  await act(async () =>
    latestMap().onSelect?.({
      kind: 'estimate',
      id: '22222222-2222-4222-8222-222222222222',
    }),
  );
  expect(screen.getByText('Estimación P-01')).toBeTruthy();
  expect(screen.getByText('Coordenadas: -39.3, -72.1')).toBeTruthy();
  expect(screen.getByText('Fuente: Adquisición satelital')).toBeTruthy();
  expect(screen.getByText('Versión de procesamiento: proc-1.0')).toBeTruthy();
  expect(
    screen.getByLabelText('Ver detalle de estimación P-01').props.href,
  ).toEqual({
    pathname: '/lakes/[id]/estimates/[estimateId]',
    params: {
      id: lake.id,
      estimateId: '22222222-2222-4222-8222-222222222222',
      include_satellite: '1',
    },
  });
  expect(
    screen.getByText('Identificador: 22222222-2222-4222-8222-222222222222'),
  ).toBeTruthy();
  expect(screen.getByText(/4.2 mg\/m³/)).toBeTruthy();
  await fireEvent.press(screen.getByText('Cerrar estimación'));
  expect(screen.queryByText('Estimación P-01')).toBeNull();
});

it('matches estimate marker selection and lake UUID case-insensitively and renders exact coordinates, value, and unit (AQU-346)', async () => {
  const estimateId = '0A4BD6D3-425B-581F-9C3E-6217F9B26032';
  jest.mocked(useEstimates).mockReturnValue({
    data: {
      items: [
        {
          id: estimateId,
          lake_id: lake.id.toUpperCase(),
          point_id: 'DEMO-N-02',
          latitude: -38.695,
          longitude: -72.59,
          value: 11.8,
          unit: 'ug/L',
          variable: 'chl_a',
          observed_at: '2026-11-15T14:00:00Z',
          status: 'experimental',
          warnings: [],
        },
      ],
      model_status: 'experimental',
      scope: 'historical_dataset_points',
    },
    isPending: false,
    isError: false,
  } as unknown as ReturnType<typeof useEstimates>);

  await render(<MapScreen />);
  await fireEvent.press(
    screen.getByLabelText(`Mostrar ${lake.name} en el mapa`),
  );

  await act(async () =>
    latestMap().onSelect?.({
      kind: 'estimate',
      id: estimateId.toLowerCase(),
    }),
  );

  expect(screen.getByText('Estimación DEMO-N-02')).toBeTruthy();
  expect(screen.getByText(`Identificador: ${estimateId}`)).toBeTruthy();
  expect(screen.getByText('Coordenadas: -38.695, -72.59')).toBeTruthy();
  expect(screen.getByText('Resultado: 11.8 ug/L · chl_a')).toBeTruthy();
});

it('shows a session-required notice and hides the satellite toggle for anonymous map users', async () => {
  jest.mocked(useCurrentUser).mockReturnValue({
    user: null,
  } as unknown as ReturnType<typeof useCurrentUser>);
  jest.mocked(useEstimates).mockReturnValue({
    data: undefined,
    isPending: true,
    isError: false,
  } as unknown as ReturnType<typeof useEstimates>);
  await render(<MapScreen />);
  await fireEvent.press(
    screen.getByLabelText(`Mostrar ${lake.name} en el mapa`),
  );
  expect(
    screen.getByText(
      'Inicia sesión para consultar las estimaciones de este lago.',
    ),
  ).toBeTruthy();
  expect(screen.queryByText('Cargando estimaciones…')).toBeNull();
  expect(screen.queryByText('Incluir estimaciones satelitales')).toBeNull();
});
it('loads a selected lake, passes its polygon to the map and supports pagination', async () => {
  await render(<MapScreen />);
  expect(latestMap().feature).toBeNull();
  await fireEvent.press(
    screen.getByLabelText(`Mostrar ${lake.name} en el mapa`),
  );
  expect(useLakeDetail).toHaveBeenLastCalledWith(lake.id);
  expect(latestMap().feature?.id).toBe(lake.id);
  await fireEvent.press(screen.getByText('Siguiente'));
  expect(useLakes).toHaveBeenLastCalledWith({ page: 2, page_size: 20 });
});
it('does not pass unavailable geometry to the native renderer', async () => {
  jest.mocked(useLakeDetail).mockReturnValue({
    data: lake,
    isPending: false,
    isError: false,
  } as unknown as ReturnType<typeof useLakeDetail>);
  await render(<MapScreen />);
  await fireEvent.press(
    screen.getByLabelText(`Mostrar ${lake.name} en el mapa`),
  );
  expect(screen.getByText(/no tiene un polígono válido/)).toBeTruthy();
  expect(latestMap().feature).toBeNull();
});

it('shows the selected station, closes its sheet and replaces it with lake information', async () => {
  jest.mocked(useStations).mockReturnValue({
    data: [{ ...station, point: { type: 'Point', coordinates: [-72, -39] } }],
    isError: false,
    isPending: false,
  } as unknown as ReturnType<typeof useStations>);
  await render(<MapScreen />);
  await fireEvent.press(
    screen.getByLabelText(`Mostrar ${lake.name} en el mapa`),
  );
  expect(
    screen.getByLabelText(`Ver detalle de ${lake.name}`).props.href.params,
  ).toEqual({ id: lake.id });
  await fireEvent.press(
    screen.getByLabelText(`Seleccionar estación ${station.name}`),
  );
  expect(screen.getByText(station.description)).toBeTruthy();
  expect(
    screen.getByLabelText(`Ver detalle de ${station.name}`).props.href.params,
  ).toEqual({ id: lake.id, stationId: station.id });
  await fireEvent.press(screen.getByText('Cerrar ficha'));
  expect(screen.queryByText(station.description)).toBeNull();
  await fireEvent.press(
    screen.getByLabelText(`Mostrar ${lake.name} en el mapa`),
  );
  expect(screen.getByText(lake.description)).toBeTruthy();
  expect(screen.queryByText(station.description)).toBeNull();
});

it('shows polygon, station, estimate, and lake-list errors with retry while preserving the selected lake (AQU-334)', async () => {
  const detailRefetch = jest.fn();
  const stationsRefetch = jest.fn();
  const estimatesRefetch = jest.fn();
  const lakesRefetch = jest.fn();

  jest.mocked(useLakeDetail).mockImplementation(
    (id) =>
      ({
        data: undefined,
        isPending: false,
        isError: Boolean(id),
        isFetching: false,
        error: id ? new Error('network error') : null,
        refetch: detailRefetch,
      }) as unknown as ReturnType<typeof useLakeDetail>,
  );
  jest.mocked(useStations).mockReturnValue({
    data: undefined,
    isPending: false,
    isError: true,
    isFetching: false,
    error: new Error('stations error'),
    refetch: stationsRefetch,
  } as unknown as ReturnType<typeof useStations>);
  jest.mocked(useEstimates).mockReturnValue({
    data: undefined,
    isPending: false,
    isError: true,
    isFetching: false,
    error: new Error('estimates error'),
    refetch: estimatesRefetch,
  } as unknown as ReturnType<typeof useEstimates>);

  const view = await render(<MapScreen />);
  await fireEvent.press(
    screen.getByLabelText(`Mostrar ${lake.name} en el mapa`),
  );

  expect(screen.getByText(/No pudimos cargar el polígono/i)).toBeTruthy();
  expect(screen.getByText(/No pudimos cargar las estaciones/i)).toBeTruthy();
  expect(
    screen.getByText('No pudimos consultar las estimaciones de este lago.'),
  ).toBeTruthy();

  const retryButtons = screen.getAllByRole('button', { name: 'Reintentar' });
  expect(retryButtons).toHaveLength(3);
  await fireEvent.press(retryButtons[0]);
  await fireEvent.press(retryButtons[1]);
  await fireEvent.press(retryButtons[2]);
  expect(detailRefetch).toHaveBeenCalledTimes(1);
  expect(stationsRefetch).toHaveBeenCalledTimes(1);
  expect(estimatesRefetch).toHaveBeenCalledTimes(1);

  // While detail refetch is in-flight, retrying disables its button without clearing selectedId.
  jest.mocked(useLakeDetail).mockImplementation(
    (id) =>
      ({
        data: undefined,
        isPending: false,
        isError: Boolean(id),
        isFetching: Boolean(id),
        error: id ? new Error('network error') : null,
        refetch: detailRefetch,
      }) as unknown as ReturnType<typeof useLakeDetail>,
  );
  await view.rerender(<MapScreen />);
  expect(
    screen.getByRole('button', { name: 'Reintentando…' }).props
      .accessibilityState?.disabled,
  ).toBe(true);

  // Recovery restores the selected lake polygon and info sheet without re-selecting.
  jest.mocked(useLakeDetail).mockImplementation(
    (id) =>
      ({
        data: id ? validLake : undefined,
        isPending: false,
        isError: false,
        isFetching: false,
        refetch: detailRefetch,
      }) as unknown as ReturnType<typeof useLakeDetail>,
  );
  jest.mocked(useStations).mockReturnValue({
    data: [{ ...station, point: { type: 'Point', coordinates: [-72, -39] } }],
    isPending: false,
    isError: false,
    isFetching: false,
    refetch: stationsRefetch,
  } as unknown as ReturnType<typeof useStations>);
  jest.mocked(useEstimates).mockReturnValue({
    data: {
      items: [],
      model_status: 'experimental',
      scope: 'historical_dataset_points',
    },
    isPending: false,
    isError: false,
    isFetching: false,
    refetch: estimatesRefetch,
  } as unknown as ReturnType<typeof useEstimates>);
  await view.rerender(<MapScreen />);

  expect(latestMap().feature?.id).toBe(lake.id);
  expect(screen.getByLabelText(`Ver detalle de ${lake.name}`)).toBeTruthy();

  // If the lake catalog subsequently fails to load (e.g. page change), keep the selected lake intact.
  jest.mocked(useLakes).mockReturnValue({
    data: undefined,
    isPending: false,
    isError: true,
    isFetching: false,
    error: new Error('catalog error'),
    refetch: lakesRefetch,
  } as unknown as ReturnType<typeof useLakes>);
  await view.rerender(<MapScreen />);

  expect(
    screen.getByText(/No pudimos cargar los lagos del mapa/i),
  ).toBeTruthy();
  expect(latestMap().feature?.id).toBe(lake.id);
  expect(screen.getByLabelText(`Ver detalle de ${lake.name}`)).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Reintentar' }));
  expect(lakesRefetch).toHaveBeenCalledTimes(1);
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
  'shows safe estimate rejection message without retry or markers for HTTP $status (AQU-348)',
  async ({ status, expectedMessage }) => {
    const estimatesRefetch = jest.fn();
    jest.mocked(useEstimates).mockReturnValue({
      data: {
        items: [
          {
            id: '22222222-2222-4222-8222-222222222222',
            lake_id: lake.id,
            point_id: 'P-SECRET',
            latitude: -39.3,
            longitude: -72.1,
            value: 9.9,
            unit: 'mg/m³',
            variable: 'chlorophyll-a',
            observed_at: '2026-10-14T12:30:00Z',
            status: 'experimental',
            warnings: [],
          },
        ],
        model_status: 'experimental',
        scope: 'historical_dataset_points',
      },
      isPending: false,
      isError: true,
      isFetching: false,
      error: new ApiError(status, 'SECRET_MAP_ACL_DETAIL'),
      savedAt: Date.UTC(2026, 11, 4, 12),
      refetch: estimatesRefetch,
    } as unknown as ReturnType<typeof useEstimates>);

    await render(<MapScreen />);
    await fireEvent.press(
      screen.getByLabelText(`Mostrar ${lake.name} en el mapa`),
    );

    expect(screen.getByText(expectedMessage)).toBeTruthy();
    expect(screen.queryByText(/SECRET_MAP_ACL_DETAIL/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull();
    expect(latestMap().estimates?.features).toEqual([]);
    expect(screen.queryByLabelText(/Seleccionar estimación/)).toBeNull();
    expect(screen.queryByText(/Mostrando datos guardados/)).toBeNull();
    expect(estimatesRefetch).not.toHaveBeenCalled();
  },
);

it('renders accessible selection controls only for valid coordinate-bearing estimates while preserving station controls (AQU-346)', async () => {
  const validEstimateId = '0A4BD6D3-425B-581F-9C3E-6217F9B26032';
  const noCoordsEstimateId = '33333333-3333-4333-8333-333333333333';
  const invalidCoordsEstimateId = '44444444-4444-4444-8444-444444444444';
  const otherLakeEstimateId = '55555555-5555-4555-8555-555555555555';

  jest.mocked(useStations).mockReturnValue({
    data: [{ ...station, point: { type: 'Point', coordinates: [-72, -39] } }],
    isError: false,
    isPending: false,
  } as unknown as ReturnType<typeof useStations>);

  jest.mocked(useEstimates).mockReturnValue({
    data: {
      items: [
        {
          id: validEstimateId,
          lake_id: lake.id.toUpperCase(),
          point_id: 'DEMO-N-02',
          latitude: -38.695,
          longitude: -72.59,
          value: 11.8,
          unit: 'ug/L',
          variable: 'chl_a',
          observed_at: '2026-11-15T14:00:00Z',
          status: 'experimental',
          warnings: [],
        },
        {
          id: noCoordsEstimateId,
          lake_id: lake.id,
          point_id: 'P-SIN-COORDS',
          latitude: null,
          longitude: null,
          value: 2.1,
          unit: 'ug/L',
          variable: 'chl_a',
          observed_at: '2026-11-15T14:00:00Z',
          status: 'experimental',
          warnings: [],
        },
        {
          id: invalidCoordsEstimateId,
          lake_id: lake.id,
          point_id: 'P-RANGO-INVALIDO',
          latitude: 95,
          longitude: -72.59,
          value: 5.4,
          unit: 'ug/L',
          variable: 'chl_a',
          observed_at: '2026-11-15T14:00:00Z',
          status: 'experimental',
          warnings: [],
        },
        {
          id: otherLakeEstimateId,
          lake_id: '99999999-9999-4999-8999-999999999999',
          point_id: 'P-OTRO-LAGO',
          latitude: -39.1,
          longitude: -72.1,
          value: 7.7,
          unit: 'ug/L',
          variable: 'chl_a',
          observed_at: '2026-11-15T14:00:00Z',
          status: 'experimental',
          warnings: [],
        },
      ],
      model_status: 'experimental',
      scope: 'historical_dataset_points',
    },
    isPending: false,
    isError: false,
  } as unknown as ReturnType<typeof useEstimates>);

  await render(<MapScreen />);
  await fireEvent.press(
    screen.getByRole('button', { name: `Mostrar ${lake.name} en el mapa` }),
  );

  const stationButton = screen.getByRole('button', {
    name: `Seleccionar estación ${station.name}`,
  });
  const estimateButton = screen.getByRole('button', {
    name: 'Seleccionar estimación DEMO-N-02',
  });
  expect(stationButton).toBeTruthy();
  expect(estimateButton).toBeTruthy();
  expect(
    screen.queryByRole('button', {
      name: 'Seleccionar estimación P-SIN-COORDS',
    }),
  ).toBeNull();
  expect(
    screen.queryByRole('button', {
      name: 'Seleccionar estimación P-RANGO-INVALIDO',
    }),
  ).toBeNull();
  expect(
    screen.queryByRole('button', {
      name: 'Seleccionar estimación P-OTRO-LAGO',
    }),
  ).toBeNull();

  await fireEvent.press(estimateButton);
  expect(screen.getByText('Estimación DEMO-N-02')).toBeTruthy();
  expect(screen.getByText(`Identificador: ${validEstimateId}`)).toBeTruthy();
  expect(screen.getByText('Coordenadas: -38.695, -72.59')).toBeTruthy();
  expect(screen.getByText('Resultado: 11.8 ug/L · chl_a')).toBeTruthy();
  expect(screen.queryByText(lake.description)).toBeNull();

  await fireEvent.press(stationButton);
  expect(screen.queryByText('Estimación DEMO-N-02')).toBeNull();
  expect(screen.getByText(station.description)).toBeTruthy();
});

it('hides accessible estimate controls and clears active estimate sheet on session loss, estimate error, or disabled scientific source while keeping stations (AQU-346)', async () => {
  const estimateId = '22222222-2222-4222-8222-222222222222';
  const validEstimatesState = {
    data: {
      items: [
        {
          id: estimateId,
          lake_id: lake.id,
          point_id: 'P-VALIDA',
          latitude: -39.3,
          longitude: -72.1,
          value: 4.2,
          unit: 'mg/m³',
          variable: 'chlorophyll-a',
          observed_at: '2026-10-14T12:30:00Z',
          status: 'experimental',
          warnings: [],
        },
      ],
      model_status: 'experimental',
      scope: 'historical_dataset_points',
    },
    isPending: false,
    isError: false,
  } as unknown as ReturnType<typeof useEstimates>;

  jest.mocked(useStations).mockReturnValue({
    data: [{ ...station, point: { type: 'Point', coordinates: [-72, -39] } }],
    isError: false,
    isPending: false,
  } as unknown as ReturnType<typeof useStations>);
  jest.mocked(useEstimates).mockReturnValue(validEstimatesState);

  const view = await render(<MapScreen />);
  await fireEvent.press(
    screen.getByLabelText(`Mostrar ${lake.name} en el mapa`),
  );
  await fireEvent.press(
    screen.getByRole('button', { name: 'Seleccionar estimación P-VALIDA' }),
  );
  expect(screen.getByText('Estimación P-VALIDA')).toBeTruthy();

  // Signing out hides estimate controls and closes the active estimate sheet without touching station controls.
  jest.mocked(useCurrentUser).mockReturnValue({
    user: null,
  } as unknown as ReturnType<typeof useCurrentUser>);
  await view.rerender(<MapScreen />);
  expect(
    screen.queryByRole('button', { name: 'Seleccionar estimación P-VALIDA' }),
  ).toBeNull();
  expect(screen.queryByText('Estimación P-VALIDA')).toBeNull();
  expect(latestMap().estimates?.features).toEqual([]);
  expect(
    screen.getByRole('button', {
      name: `Seleccionar estación ${station.name}`,
    }),
  ).toBeTruthy();

  // Restoring session with an errored query keeps controls hidden and exposes no stale items.
  jest.mocked(useCurrentUser).mockReturnValue({
    user: { id: 'franco' },
  } as unknown as ReturnType<typeof useCurrentUser>);
  jest.mocked(useEstimates).mockReturnValue({
    ...validEstimatesState,
    isError: true,
    error: new ApiError(403, 'FORBIDDEN'),
  } as unknown as ReturnType<typeof useEstimates>);
  await view.rerender(<MapScreen />);
  expect(
    screen.queryByRole('button', { name: 'Seleccionar estimación P-VALIDA' }),
  ).toBeNull();
  expect(screen.queryByText('Estimación P-VALIDA')).toBeNull();
  expect(
    screen.getByRole('button', {
      name: `Seleccionar estación ${station.name}`,
    }),
  ).toBeTruthy();

  // Disabled scientific source exposes neither estimate buttons nor markers.
  jest.mocked(scientificSource).mockReturnValue('disabled');
  jest.mocked(useEstimates).mockReturnValue(validEstimatesState);
  await view.rerender(<MapScreen />);
  expect(
    screen.queryByRole('button', { name: 'Seleccionar estimación P-VALIDA' }),
  ).toBeNull();
  expect(latestMap().estimates?.features).toEqual([]);
  expect(
    screen.getByRole('button', {
      name: `Seleccionar estación ${station.name}`,
    }),
  ).toBeTruthy();
});
