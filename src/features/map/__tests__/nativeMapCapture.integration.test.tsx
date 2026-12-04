import { fireEvent, render, screen } from '@testing-library/react-native';
import { MapScreen } from '../presentation/MapScreen';
import { ObservationScreen } from '../../observations/presentation/ObservationScreen';
import { useLakes } from '../../lakes/application/useLakes';
import { useLakeDetail } from '../../lakes/application/useLakeDetail';
import { useStations } from '../../lakes/application/useStations';
import { useCurrentUser } from '../../auth/application/useCurrentUser';
import { useEstimates } from '../../scientific/application/useScientific';
import { observationStore } from '../../observations/data/observationStore';
import { captureServices } from '../../observations/data/captureServices';
import { lake, station } from '../../lakes/__tests__/fixtures';

jest.mock('@maplibre/maplibre-react-native', () => {
  const { View } = jest.requireActual('react-native');
  return {
    Map: View,
    Camera: (props: object) => <View testID="map-camera" {...props} />,
    GeoJSONSource: (props: object) => <View testID="map-source" {...props} />,
    Layer: (props: object) => <View testID="map-layer" {...props} />,
  };
});

jest.mock('../../lakes/application/useLakes');
jest.mock('../../lakes/application/useLakeDetail');
jest.mock('../../lakes/application/useStations');
jest.mock('../../auth/application/useCurrentUser');
jest.mock('../../scientific/application/useScientific');
jest.mock('../../scientific/application/scientificSource', () => ({
  scientificSource: () => 'live',
}));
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
jest.mock('expo-router', () => ({
  Link: jest.requireActual('react-native').Text,
}));

const panguipulliWithPolygon = {
  ...lake,
  geom: {
    type: 'Polygon',
    coordinates: [
      [
        [-72.42, -39.72],
        [-72.18, -39.72],
        [-72.18, -39.58],
        [-72.42, -39.58],
        [-72.42, -39.72],
      ],
    ],
  },
};

beforeEach(() => {
  jest.mocked(useCurrentUser).mockReturnValue({
    user: { id: 'franco' },
    status: 'ready',
  } as unknown as ReturnType<typeof useCurrentUser>);
  jest.mocked(useLakes).mockReturnValue({
    data: { items: [lake], total: 1 },
    isPending: false,
    isError: false,
    isFetching: false,
    refetch: jest.fn(),
  } as unknown as ReturnType<typeof useLakes>);
  jest.mocked(useLakeDetail).mockImplementation(
    (id) =>
      ({
        data: id ? panguipulliWithPolygon : undefined,
        isPending: false,
        isError: false,
        refetch: jest.fn(),
      }) as unknown as ReturnType<typeof useLakeDetail>,
  );
  jest.mocked(useStations).mockReturnValue({
    data: [
      { ...station, point: { type: 'Point', coordinates: [-72.3, -39.65] } },
    ],
    isPending: false,
    isError: false,
    refetch: jest.fn(),
  } as unknown as ReturnType<typeof useStations>);
  jest.mocked(useEstimates).mockReturnValue({
    data: {
      items: [],
      model_status: 'experimental',
      scope: 'historical_dataset_points',
    },
    isPending: false,
    isError: false,
    refetch: jest.fn(),
  } as unknown as ReturnType<typeof useEstimates>);
  jest.mocked(observationStore.latest).mockReset().mockResolvedValue(null);
  jest.mocked(observationStore.save).mockReset().mockResolvedValue();
  jest.mocked(observationStore.list).mockReset().mockResolvedValue([]);
  jest.mocked(observationStore.remove).mockReset().mockResolvedValue();
  jest.mocked(captureServices.captureLocation).mockReset();
});

describe('AQU-333 · Captured position alongside the selected lake polygon', () => {
  it('renders both captured marker and lake polygon inside the embedded map and updates camera bounds', async () => {
    jest
      .mocked(captureServices.captureLocation)
      .mockResolvedValueOnce({
        latitude: -39.64,
        longitude: -72.33,
        accuracy: 5,
        capturedAt: '2026-12-04T01:00:00Z',
      })
      .mockResolvedValueOnce({
        latitude: -39.81,
        longitude: -72.55,
        accuracy: 6,
        capturedAt: '2026-12-04T01:05:00Z',
      });

    await render(<ObservationScreen lakeId={lake.id} />);
    await screen.findByLabelText(`Lago seleccionado: ${lake.name}`);

    await fireEvent.press(
      screen.getByRole('button', { name: 'Capturar ubicación' }),
    );

    expect(
      screen.getByText(
        'Punto azul: posición capturada. Contorno turquesa: lago seleccionado.',
      ),
    ).toBeTruthy();
    expect(
      screen.getByLabelText('Mapa de posición capturada y lago seleccionado'),
    ).toBeTruthy();

    const sources = screen.getAllByTestId('map-source');
    expect(
      sources.find((source) => source.props.id === 'selected-lake')?.props.data
        .properties.name,
    ).toBe(lake.name);
    expect(
      sources.find((source) => source.props.id === 'captured-location')?.props
        .data.geometry.coordinates,
    ).toEqual([-72.33, -39.64]);
    expect(screen.getByTestId('map-camera').props.bounds).toEqual([
      -72.42, -39.72, -72.18, -39.58,
    ]);

    await fireEvent.press(
      screen.getByRole('button', { name: 'Actualizar ubicación' }),
    );

    expect(
      screen
        .getAllByTestId('map-source')
        .find((source) => source.props.id === 'captured-location')?.props.data
        .geometry.coordinates,
    ).toEqual([-72.55, -39.81]);
    expect(screen.getByTestId('map-camera').props.bounds).toEqual([
      -72.55, -39.81, -72.18, -39.58,
    ]);
  });

  it('frames the captured point cleanly and updates the legend when the lake polygon is unavailable', async () => {
    jest.mocked(useLakeDetail).mockReturnValue({
      data: lake,
      isPending: false,
      isError: false,
      refetch: jest.fn(),
    } as unknown as ReturnType<typeof useLakeDetail>);
    jest.mocked(captureServices.captureLocation).mockResolvedValueOnce({
      latitude: -39.64,
      longitude: -72.33,
      accuracy: 5,
      capturedAt: '2026-12-04T01:00:00Z',
    });

    await render(<ObservationScreen lakeId={lake.id} />);
    await screen.findByLabelText(`Lago seleccionado: ${lake.name}`);

    await fireEvent.press(
      screen.getByRole('button', { name: 'Capturar ubicación' }),
    );

    expect(
      screen.getByText(
        'Punto azul: posición capturada. El polígono del lago no está disponible.',
      ),
    ).toBeTruthy();
    expect(screen.getByTestId('map-camera').props.bounds).toBeUndefined();
    expect(screen.getByTestId('map-camera').props.center).toEqual([
      -72.33, -39.64,
    ]);
  });
});

describe('AQU-334 · Map degradation and recovery without losing the selected lake', () => {
  it('shows map failure and recovers on retry while keeping the selected lake polygon, stations, and sheet', async () => {
    await render(<MapScreen />);
    await fireEvent.press(
      screen.getByLabelText(`Mostrar ${lake.name} en el mapa`),
    );

    expect(screen.getByLabelText(`Ver detalle de ${lake.name}`)).toBeTruthy();
    expect(screen.getByTestId('map-camera').props.bounds).toEqual([
      -72.42, -39.72, -72.18, -39.58,
    ]);

    await fireEvent(screen.getByTestId('lake-map'), 'onDidFailLoadingMap');

    expect(
      screen.getByText('No se pudo cargar el mapa. Comprueba tu conexión.'),
    ).toBeTruthy();
    expect(screen.getByLabelText(`Ver detalle de ${lake.name}`)).toBeTruthy();
    expect(
      screen
        .getAllByTestId('map-source')
        .find((source) => source.props.id === 'selected-lake')?.props.data.id,
    ).toBe(lake.id);

    await fireEvent.press(screen.getByRole('button', { name: 'Reintentar' }));
    expect(screen.getByText('Cargando mapa…')).toBeTruthy();
    expect(screen.getByLabelText(`Ver detalle de ${lake.name}`)).toBeTruthy();

    await fireEvent(screen.getByTestId('lake-map'), 'onDidFinishLoadingMap');

    expect(screen.queryByTestId('lake-map-status')).toBeNull();
    expect(screen.getByLabelText(`Ver detalle de ${lake.name}`)).toBeTruthy();
    expect(screen.getByTestId('map-camera').props.bounds).toEqual([
      -72.42, -39.72, -72.18, -39.58,
    ]);
    expect(
      screen
        .getAllByTestId('map-source')
        .find((source) => source.props.id === 'stations')?.props.data.features,
    ).toHaveLength(1);
  });

  it('retries a failed lake polygon query without clearing the chosen lake selection', async () => {
    const refetch = jest.fn();
    jest.mocked(useLakeDetail).mockImplementation(
      (id) =>
        ({
          data: undefined,
          isPending: false,
          isError: Boolean(id),
          error: id ? new Error('network error') : null,
          refetch,
        }) as unknown as ReturnType<typeof useLakeDetail>,
    );

    const view = await render(<MapScreen />);
    await fireEvent.press(
      screen.getByLabelText(`Mostrar ${lake.name} en el mapa`),
    );

    expect(screen.getByText(/No pudimos cargar el polígono/i)).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: 'Reintentar' }));
    expect(refetch).toHaveBeenCalledTimes(1);

    jest.mocked(useLakeDetail).mockImplementation(
      (id) =>
        ({
          data: id ? panguipulliWithPolygon : undefined,
          isPending: false,
          isError: false,
          refetch,
        }) as unknown as ReturnType<typeof useLakeDetail>,
    );
    await view.rerender(<MapScreen />);

    expect(screen.getByLabelText(`Ver detalle de ${lake.name}`)).toBeTruthy();
    expect(screen.getByTestId('map-camera').props.bounds).toEqual([
      -72.42, -39.72, -72.18, -39.58,
    ]);
  });

  it('recovers the embedded observation map after failure without losing captured fields or lake polygon', async () => {
    jest.mocked(captureServices.captureLocation).mockResolvedValueOnce({
      latitude: -39.64,
      longitude: -72.33,
      accuracy: 5,
      capturedAt: '2026-12-04T01:00:00Z',
    });

    await render(<ObservationScreen lakeId={lake.id} />);
    await fireEvent.changeText(
      await screen.findByLabelText('Nota de terreno'),
      'Conservar nota durante fallo del mapa',
    );
    await fireEvent.press(
      screen.getByRole('button', { name: 'Capturar ubicación' }),
    );

    await fireEvent(screen.getByTestId('lake-map'), 'onDidFailLoadingMap');
    expect(
      screen.getByText('No se pudo cargar el mapa. Comprueba tu conexión.'),
    ).toBeTruthy();
    expect(
      screen.getByDisplayValue('Conservar nota durante fallo del mapa'),
    ).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: 'Reintentar' }));
    await fireEvent(screen.getByTestId('lake-map'), 'onDidFinishLoadingMap');

    expect(screen.queryByTestId('lake-map-status')).toBeNull();
    expect(
      screen.getByDisplayValue('Conservar nota durante fallo del mapa'),
    ).toBeTruthy();
    expect(
      screen
        .getAllByTestId('map-source')
        .find((source) => source.props.id === 'selected-lake')?.props.data.id,
    ).toBe(lake.id);
    expect(
      screen
        .getAllByTestId('map-source')
        .find((source) => source.props.id === 'captured-location')?.props.data
        .geometry.coordinates,
    ).toEqual([-72.33, -39.64]);
  });
});
