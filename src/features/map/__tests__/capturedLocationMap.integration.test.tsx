import type { Ref } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { ObservationScreen } from '../../observations/presentation/ObservationScreen';
import { useCurrentUser } from '../../auth/application/useCurrentUser';
import { useLakeDetail } from '../../lakes/application/useLakeDetail';
import { observationStore } from '../../observations/data/observationStore';
import { captureServices } from '../../observations/data/captureServices';
import { lake } from '../../lakes/__tests__/fixtures';

const mockFitBounds = jest.fn();
const mockEaseTo = jest.fn();

jest.mock('@maplibre/maplibre-react-native', () => {
  const React = jest.requireActual('react');
  const { View } = jest.requireActual('react-native');
  return {
    Map: View,
    Camera: ({ ref, ...props }: { ref?: Ref<unknown> }) => {
      React.useImperativeHandle(ref, () => ({
        fitBounds: mockFitBounds,
        easeTo: mockEaseTo,
      }));
      return <View testID="map-camera" {...props} />;
    },
    GeoJSONSource: (props: object) => <View testID="map-source" {...props} />,
    Layer: (props: object) => <View testID="map-layer" {...props} />,
  };
});

jest.mock('../../auth/application/useCurrentUser');
jest.mock('../../lakes/application/useLakeDetail');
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
  mockFitBounds.mockClear();
  mockEaseTo.mockClear();
  jest.mocked(useCurrentUser).mockReturnValue({
    user: { id: 'franco' },
    status: 'ready',
  } as unknown as ReturnType<typeof useCurrentUser>);
  jest.mocked(useLakeDetail).mockReturnValue({
    data: panguipulliWithPolygon,
    isPending: false,
    isError: false,
    isOffline: false,
    refetch: jest.fn(),
  } as unknown as ReturnType<typeof useLakeDetail>);
  jest.mocked(observationStore.latest).mockReset().mockResolvedValue(null);
  jest.mocked(observationStore.save).mockReset().mockResolvedValue();
  jest.mocked(observationStore.list).mockReset().mockResolvedValue([]);
  jest.mocked(observationStore.remove).mockReset().mockResolvedValue();
  jest.mocked(captureServices.captureLocation).mockReset();
});

it('shows captured marker and frames both capture and lake polygon across inside and outside updates (AQU-333)', async () => {
  jest.useFakeTimers();
  try {
    jest
      .mocked(captureServices.captureLocation)
      .mockResolvedValueOnce({
        latitude: -39.64,
        longitude: -72.33,
        accuracy: 5,
        capturedAt: '2026-12-04T03:00:00Z',
      })
      .mockResolvedValueOnce({
        latitude: -39.81,
        longitude: -72.55,
        accuracy: 6,
        capturedAt: '2026-12-04T03:05:00Z',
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

    await fireEvent(screen.getByTestId('lake-map-container'), 'layout', {
      nativeEvent: { layout: { width: 345, height: 240 } },
    });
    await fireEvent(screen.getByTestId('lake-map'), 'onDidFinishLoadingMap');
    await act(async () => {
      jest.runOnlyPendingTimers();
    });
    expect(mockFitBounds).toHaveBeenLastCalledWith(
      [-72.42, -39.72, -72.18, -39.58],
      {
        padding: { top: 28, right: 34, bottom: 28, left: 34 },
        duration: 300,
        easing: 'ease',
      },
    );

    await fireEvent.press(
      screen.getByRole('button', { name: 'Actualizar ubicación' }),
    );
    await act(async () => {
      jest.runOnlyPendingTimers();
    });

    expect(
      screen
        .getAllByTestId('map-source')
        .find((source) => source.props.id === 'captured-location')?.props.data
        .geometry.coordinates,
    ).toEqual([-72.55, -39.81]);
    expect(screen.getByTestId('map-camera').props.bounds).toEqual([
      -72.55, -39.81, -72.18, -39.58,
    ]);
    expect(mockFitBounds).toHaveBeenLastCalledWith(
      [-72.55, -39.81, -72.18, -39.58],
      {
        padding: { top: 28, right: 34, bottom: 28, left: 34 },
        duration: 300,
        easing: 'ease',
      },
    );
  } finally {
    jest.useRealTimers();
  }
});

it('centers on a recovered capture without polygon and re-frames once the lake polygon loads (AQU-333)', async () => {
  jest.useFakeTimers();
  try {
    jest.mocked(observationStore.latest).mockResolvedValueOnce({
      version: 1,
      id: lake.id,
      ownerId: 'franco',
      apiScope: 'test',
      lakeName: lake.name,
      values: {
        lakeId: lake.id,
        observedAt: '2026-12-04T02:00:00Z',
        note: 'Borrador recuperado',
        photoUri: null,
        location: {
          latitude: -39.64,
          longitude: -72.33,
          accuracy: 4.5,
          capturedAt: '2026-12-04T02:00:00Z',
        },
      },
      savedAt: '2026-12-04T02:01:00Z',
      status: 'pending_send',
    });
    jest.mocked(useLakeDetail).mockReturnValue({
      data: lake,
      isPending: false,
      isError: false,
      isOffline: false,
      refetch: jest.fn(),
    } as unknown as ReturnType<typeof useLakeDetail>);

    const view = await render(<ObservationScreen lakeId={lake.id} />);
    await screen.findByText(
      'Punto azul: posición capturada. El polígono del lago no está disponible.',
    );

    await fireEvent(screen.getByTestId('lake-map-container'), 'layout', {
      nativeEvent: { layout: { width: 345, height: 240 } },
    });
    await fireEvent(screen.getByTestId('lake-map'), 'onDidFinishLoadingMap');
    await act(async () => {
      jest.runOnlyPendingTimers();
    });

    expect(screen.getByTestId('map-camera').props.bounds).toBeUndefined();
    expect(screen.getByTestId('map-camera').props.center).toEqual([
      -72.33, -39.64,
    ]);
    expect(mockEaseTo).toHaveBeenLastCalledWith({
      center: [-72.33, -39.64],
      zoom: 13,
      padding: { top: 28, right: 34, bottom: 28, left: 34 },
      duration: 300,
      easing: 'ease',
    });

    jest.mocked(useLakeDetail).mockReturnValue({
      data: panguipulliWithPolygon,
      isPending: false,
      isError: false,
      isOffline: false,
      refetch: jest.fn(),
    } as unknown as ReturnType<typeof useLakeDetail>);

    await view.rerender(<ObservationScreen lakeId={lake.id} />);
    await act(async () => {
      jest.runOnlyPendingTimers();
    });

    expect(
      screen.getByText(
        'Punto azul: posición capturada. Contorno turquesa: lago seleccionado.',
      ),
    ).toBeTruthy();
    expect(screen.getByTestId('map-camera').props.bounds).toEqual([
      -72.42, -39.72, -72.18, -39.58,
    ]);
    expect(mockFitBounds).toHaveBeenLastCalledWith(
      [-72.42, -39.72, -72.18, -39.58],
      {
        padding: { top: 28, right: 34, bottom: 28, left: 34 },
        duration: 300,
        easing: 'ease',
      },
    );
  } finally {
    jest.useRealTimers();
  }
});
