import type { Ref } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { LakeMap } from '../presentation/LakeMap';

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

beforeEach(() => {
  mockFitBounds.mockClear();
  mockEaseTo.mockClear();
});

it('selects only a marker that belongs to the displayed estimate collection', async () => {
  const onSelect = jest.fn();
  await render(
    <LakeMap
      estimates={{
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            properties: { id: 'estimate-1', pointId: 'P-01' },
            geometry: { type: 'Point', coordinates: [-72, -39] },
          },
        ],
      }}
      onSelect={onSelect}
    />,
  );
  const source = screen
    .getAllByTestId('map-source')
    .find((item) => item.props.id === 'estimates');
  const stopPropagation = jest.fn();
  await fireEvent(source!, 'onPress', {
    stopPropagation,
    nativeEvent: { features: [{ properties: { id: 'estimate-1' } }] },
  });
  expect(onSelect).toHaveBeenCalledWith({ kind: 'estimate', id: 'estimate-1' });
  await fireEvent(source!, 'onPress', {
    stopPropagation,
    nativeEvent: { features: [{ properties: { id: 'ESTIMATE-1' } }] },
  });
  expect(onSelect).toHaveBeenLastCalledWith({
    kind: 'estimate',
    id: 'estimate-1',
  });
  await fireEvent(source!, 'onPress', {
    stopPropagation,
    nativeEvent: { features: [{ properties: { id: 'unknown' } }] },
  });
  expect(onSelect).toHaveBeenCalledTimes(2);
});

it('handles malformed or partial GeoJSONSource onPress events defensively for lake, stations, and estimates', async () => {
  const onSelect = jest.fn();
  await render(
    <LakeMap
      feature={{
        type: 'Feature',
        properties: { id: 'lake-1', name: 'Panguipulli' },
        geometry: {
          type: 'Polygon',
          coordinates: [
            [
              [-72.4, -39.7],
              [-72.3, -39.7],
              [-72.3, -39.6],
              [-72.4, -39.7],
            ],
          ],
        },
      }}
      stations={{
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            properties: { id: 'station-1', name: 'Bahía' },
            geometry: { type: 'Point', coordinates: [-72.35, -39.65] },
          },
        ],
      }}
      estimates={{
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            properties: { id: 'estimate-1', pointId: 'P-01' },
            geometry: { type: 'Point', coordinates: [-72.32, -39.66] },
          },
        ],
      }}
      onSelect={onSelect}
    />,
  );

  const sources = screen.getAllByTestId('map-source');
  const lakeSource = sources.find((item) => item.props.id === 'selected-lake')!;
  const stationSource = sources.find((item) => item.props.id === 'stations')!;
  const estimateSource = sources.find((item) => item.props.id === 'estimates')!;

  // Missing stopPropagation, nativeEvent, or features must not throw.
  await fireEvent(lakeSource, 'onPress', {});
  expect(onSelect).toHaveBeenCalledWith({ kind: 'lake', id: 'lake-1' });

  await fireEvent(stationSource, 'onPress', {});
  await fireEvent(stationSource, 'onPress', { nativeEvent: {} });
  await fireEvent(stationSource, 'onPress', {
    nativeEvent: {
      features: [{ properties: null }, { properties: { id: 42 } }],
    },
  });
  await fireEvent(estimateSource, 'onPress', {
    nativeEvent: { features: [] },
  });
  expect(onSelect).toHaveBeenCalledTimes(1);

  // Skips non-matching first feature and accepts top-level feature.id fallback case-insensitively.
  await fireEvent(stationSource, 'onPress', {
    nativeEvent: {
      features: [{ properties: { id: 'other' } }, { id: 'STATION-1' }],
    },
  });
  expect(onSelect).toHaveBeenLastCalledWith({
    kind: 'station',
    id: 'station-1',
  });

  await fireEvent(estimateSource, 'onPress', {
    nativeEvent: {
      features: [{ properties: {} }, { id: 'ESTIMATE-1' }],
    },
  });
  expect(onSelect).toHaveBeenLastCalledWith({
    kind: 'estimate',
    id: 'estimate-1',
  });
});

it('renders estimate points with a different marker style from stations', async () => {
  await render(
    <LakeMap
      stations={{ type: 'FeatureCollection', features: [] }}
      estimates={{ type: 'FeatureCollection', features: [] }}
    />,
  );
  const layers = screen.getAllByTestId('map-layer');
  const station = layers.find((layer) => layer.props.id === 'station-markers');
  const estimate = layers.find(
    (layer) => layer.props.id === 'estimate-markers',
  );
  expect(station?.props.paint['circle-color']).not.toBe(
    estimate?.props.paint['circle-color'],
  );
});

it('shows the captured position and includes it in the selected lake bounds', async () => {
  const feature = {
    type: 'Feature' as const,
    properties: { id: 'lake-1', name: 'Panguipulli' },
    geometry: {
      type: 'Polygon' as const,
      coordinates: [
        [
          [-72.4, -39.7],
          [-72.3, -39.7],
          [-72.3, -39.6],
          [-72.4, -39.7],
        ],
      ],
    },
  };
  await render(
    <LakeMap
      feature={feature}
      observationLocation={{ longitude: -72.5, latitude: -39.8 }}
    />,
  );
  expect(screen.getByTestId('map-camera').props.bounds).toEqual([
    -72.5, -39.8, -72.3, -39.6,
  ]);
  const marker = screen
    .getAllByTestId('map-source')
    .find((source) => source.props.id === 'captured-location');
  expect(marker?.props.data.geometry.coordinates).toEqual([-72.5, -39.8]);
});

it('shows loading, accepts native success and recovers from a failed load', async () => {
  await render(<LakeMap />);
  expect(screen.getByText('Cargando mapa…')).toBeTruthy();
  await fireEvent(screen.getByTestId('lake-map'), 'onDidFinishLoadingMap');
  expect(screen.queryByText('Cargando mapa…')).toBeNull();
  await fireEvent(screen.getByTestId('lake-map'), 'onDidFailLoadingMap');
  expect(screen.getByText(/No se pudo cargar el mapa/)).toBeTruthy();
  await fireEvent.press(screen.getByText('Reintentar'));
  expect(screen.getByText('Cargando mapa…')).toBeTruthy();
  await fireEvent(screen.getByTestId('lake-map'), 'onDidFinishLoadingMap');
  expect(screen.queryByText('Reintentar')).toBeNull();
});

it('re-fits polygon bounds when the map container resizes for an open or closed info sheet', async () => {
  jest.useFakeTimers();
  try {
    const panguipulliFeature = {
      type: 'Feature' as const,
      id: 'e8ed7889-d7f1-587a-84d0-ee1710418947',
      properties: {
        id: 'e8ed7889-d7f1-587a-84d0-ee1710418947',
        name: 'Lago Panguipulli',
      },
      geometry: {
        type: 'Polygon' as const,
        coordinates: [
          [
            [-72.3507461589162, -39.84166943891911],
            [-72.08338151150703, -39.84166943891911],
            [-72.08338151150703, -39.61672472888423],
            [-72.3507461589162, -39.61672472888423],
            [-72.3507461589162, -39.84166943891911],
          ],
        ],
      },
    };
    const expectedBounds = [
      -72.3507461589162, -39.84166943891911, -72.08338151150703,
      -39.61672472888423,
    ];

    await render(<LakeMap feature={panguipulliFeature} />);
    await fireEvent(screen.getByTestId('lake-map'), 'onDidFinishLoadingMap');
    expect(mockFitBounds).not.toHaveBeenCalled();

    // Sheet open shrinks map height from ~398dp to ~126dp without changing bounds.
    await fireEvent(screen.getByTestId('lake-map-container'), 'layout', {
      nativeEvent: { layout: { width: 411, height: 126 } },
    });
    await act(async () => {
      jest.runOnlyPendingTimers();
    });
    expect(mockFitBounds).toHaveBeenCalledTimes(1);
    expect(mockFitBounds).toHaveBeenLastCalledWith(expectedBounds, {
      padding: { top: 15, right: 40, bottom: 15, left: 40 },
      duration: 300,
      easing: 'ease',
    });

    // Closing the sheet expands map height back to ~398dp and re-fits bounds.
    await fireEvent(screen.getByTestId('lake-map-container'), 'layout', {
      nativeEvent: { layout: { width: 411, height: 398 } },
    });
    await act(async () => {
      jest.runOnlyPendingTimers();
    });
    expect(mockFitBounds).toHaveBeenCalledTimes(2);
    expect(mockFitBounds).toHaveBeenLastCalledWith(expectedBounds, {
      padding: { top: 40, right: 40, bottom: 40, left: 40 },
      duration: 300,
      easing: 'ease',
    });
  } finally {
    jest.useRealTimers();
  }
});

it('renders a distinct captured marker style, refits bounds when location updates, and centers when polygon is missing (AQU-333)', async () => {
  jest.useFakeTimers();
  try {
    const feature = {
      type: 'Feature' as const,
      properties: { id: 'lake-1', name: 'Panguipulli' },
      geometry: {
        type: 'Polygon' as const,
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
    const view = await render(
      <LakeMap
        feature={feature}
        stations={{ type: 'FeatureCollection', features: [] }}
        estimates={{ type: 'FeatureCollection', features: [] }}
        observationLocation={{ longitude: -72.33, latitude: -39.64 }}
      />,
    );

    const layers = screen.getAllByTestId('map-layer');
    const lakeFill = layers.find((layer) => layer.props.id === 'lake-fill');
    const lakeOutline = layers.find(
      (layer) => layer.props.id === 'lake-outline',
    );
    const station = layers.find(
      (layer) => layer.props.id === 'station-markers',
    );
    const estimate = layers.find(
      (layer) => layer.props.id === 'estimate-markers',
    );
    const captured = layers.find(
      (layer) => layer.props.id === 'captured-location-marker',
    );

    expect(captured?.props.paint['circle-color']).toBe('#2656C7');
    expect(captured?.props.paint['circle-color']).not.toBe(
      station?.props.paint['circle-color'],
    );
    expect(captured?.props.paint['circle-color']).not.toBe(
      estimate?.props.paint['circle-color'],
    );
    expect(captured?.props.paint['circle-color']).not.toBe(
      lakeOutline?.props.paint['line-color'],
    );
    expect(lakeFill?.props.paint['fill-color']).toBe('#006879');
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

    await view.rerender(
      <LakeMap
        feature={feature}
        observationLocation={{ longitude: -72.55, latitude: -39.81 }}
      />,
    );
    await act(async () => {
      jest.runOnlyPendingTimers();
    });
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

    await view.rerender(
      <LakeMap
        feature={feature}
        observationLocation={{ longitude: Number.NaN, latitude: -39.64 }}
      />,
    );
    expect(screen.getByTestId('map-camera').props.bounds).toEqual([
      -72.42, -39.72, -72.18, -39.58,
    ]);
    expect(
      screen
        .getAllByTestId('map-source')
        .find((source) => source.props.id === 'captured-location'),
    ).toBeUndefined();

    await view.rerender(
      <LakeMap
        feature={null}
        observationLocation={{ longitude: -72.33, latitude: -39.64 }}
      />,
    );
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
  } finally {
    jest.useRealTimers();
  }
});

it('preserves the selected lake polygon, bounds, stations, and capture across degradation and repeated retries (AQU-334)', async () => {
  jest.useFakeTimers();
  try {
    const feature = {
      type: 'Feature' as const,
      properties: { id: 'lake-1', name: 'Panguipulli' },
      geometry: {
        type: 'Polygon' as const,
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
    const stations = {
      type: 'FeatureCollection' as const,
      features: [
        {
          type: 'Feature' as const,
          id: 'station-1',
          properties: { id: 'station-1', name: 'Bahía' },
          geometry: { type: 'Point' as const, coordinates: [-72.3, -39.65] },
        },
      ],
    };

    await render(
      <LakeMap
        feature={feature}
        stations={stations}
        observationLocation={{ longitude: -72.5, latitude: -39.8 }}
      />,
    );
    await fireEvent(screen.getByTestId('lake-map-container'), 'layout', {
      nativeEvent: { layout: { width: 411, height: 398 } },
    });

    await fireEvent(screen.getByTestId('lake-map'), 'onDidFailLoadingMap');
    expect(screen.getByTestId('lake-map-status')).toBeTruthy();
    expect(
      screen.getByText('No se pudo cargar el mapa. Comprueba tu conexión.'),
    ).toBeTruthy();
    expect(screen.getByTestId('map-camera').props.bounds).toEqual([
      -72.5, -39.8, -72.18, -39.58,
    ]);

    await fireEvent.press(screen.getByRole('button', { name: 'Reintentar' }));
    expect(screen.getByText('Cargando mapa…')).toBeTruthy();
    await fireEvent(screen.getByTestId('lake-map'), 'onDidFailLoadingMap');
    expect(
      screen.getByText('No se pudo cargar el mapa. Comprueba tu conexión.'),
    ).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: 'Reintentar' }));
    await fireEvent(screen.getByTestId('lake-map'), 'onDidFinishLoadingMap');
    await act(async () => {
      jest.runOnlyPendingTimers();
    });

    expect(screen.queryByTestId('lake-map-status')).toBeNull();
    expect(screen.getByTestId('map-camera').props.bounds).toEqual([
      -72.5, -39.8, -72.18, -39.58,
    ]);
    expect(mockFitBounds).toHaveBeenCalledTimes(1);
    expect(mockFitBounds).toHaveBeenLastCalledWith(
      [-72.5, -39.8, -72.18, -39.58],
      {
        padding: { top: 40, right: 40, bottom: 40, left: 40 },
        duration: 300,
        easing: 'ease',
      },
    );
    const sources = screen.getAllByTestId('map-source');
    expect(
      sources.find((source) => source.props.id === 'selected-lake')?.props.data,
    ).toEqual(feature);
    expect(
      sources.find((source) => source.props.id === 'stations')?.props.data,
    ).toEqual(stations);
    expect(
      sources.find((source) => source.props.id === 'captured-location')?.props
        .data.geometry.coordinates,
    ).toEqual([-72.5, -39.8]);

    // Also verify mid-session degradation after an initial successful load.
    await fireEvent(screen.getByTestId('lake-map'), 'onDidFailLoadingMap');
    expect(screen.getByTestId('lake-map-status')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Reintentar' }));
    await fireEvent(screen.getByTestId('lake-map'), 'onDidFinishLoadingMap');
    await act(async () => {
      jest.runOnlyPendingTimers();
    });
    expect(screen.queryByTestId('lake-map-status')).toBeNull();
    expect(mockFitBounds).toHaveBeenCalledTimes(2);
  } finally {
    jest.useRealTimers();
  }
});
