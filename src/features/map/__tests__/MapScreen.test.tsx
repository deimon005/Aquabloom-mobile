import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { MapScreen } from '../presentation/MapScreen';
import { LakeMap } from '../presentation/LakeMap';
import { useLakes } from '../../lakes/application/useLakes';
import { useLakeDetail } from '../../lakes/application/useLakeDetail';
import { useStations } from '../../lakes/application/useStations';
import { useCurrentUser } from '../../auth/application/useCurrentUser';
import { useEstimates } from '../../scientific/application/useScientific';
import { lake, station } from '../../lakes/__tests__/fixtures';

jest.mock('../presentation/LakeMap', () => ({ LakeMap: jest.fn(() => null) }));
jest.mock('../../lakes/application/useLakes');
jest.mock('../../lakes/application/useLakeDetail');
jest.mock('../../lakes/application/useStations');
jest.mock('../../auth/application/useCurrentUser');
jest.mock('../../scientific/application/useScientific');
jest.mock('../../scientific/application/scientificSource', () => ({
  scientificSource: () => 'live',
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
