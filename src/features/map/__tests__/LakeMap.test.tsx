import { fireEvent, render, screen } from '@testing-library/react-native';
import { LakeMap } from '../presentation/LakeMap';

jest.mock('@maplibre/maplibre-react-native', () => {
  const { View } = jest.requireActual('react-native');
  return {
    Map: View,
    Camera: (props: object) => <View testID="map-camera" {...props} />,
    GeoJSONSource: (props: object) => <View testID="map-source" {...props} />,
    Layer: (props: object) => <View testID="map-layer" {...props} />,
  };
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
    nativeEvent: { features: [{ properties: { id: 'unknown' } }] },
  });
  expect(onSelect).toHaveBeenCalledTimes(1);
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

it('frames Panguipulli polygon with exact GeoJSON coordinates, fill/outline layers, and camera bounds when switching lakes', async () => {
  const villarricaFeature = {
    type: 'Feature' as const,
    id: '44444444-4444-4444-8444-444444444444',
    properties: {
      id: '44444444-4444-4444-8444-444444444444',
      name: 'Lago Villarrica',
    },
    geometry: {
      type: 'Polygon' as const,
      coordinates: [
        [
          [-72.2, -39.7],
          [-72.1, -39.7],
          [-72.1, -39.6],
          [-72.2, -39.6],
          [-72.2, -39.7],
        ],
      ],
    },
  };
  const panguipulliFeature = {
    type: 'Feature' as const,
    id: '55555555-5555-4555-8555-555555555555',
    properties: {
      id: '55555555-5555-4555-8555-555555555555',
      name: 'Lago Panguipulli',
    },
    geometry: {
      type: 'Polygon' as const,
      coordinates: [
        [
          [-72.15, -39.75],
          [-72.08, -39.75],
          [-72.08, -39.68],
          [-72.15, -39.68],
          [-72.15, -39.75],
        ],
      ],
    },
  };

  const view = await render(<LakeMap feature={villarricaFeature} />);
  expect(screen.getByTestId('map-camera').props.bounds).toEqual([
    -72.2, -39.7, -72.1, -39.6,
  ]);

  await view.rerender(<LakeMap feature={panguipulliFeature} />);
  const camera = screen.getByTestId('map-camera');
  expect(camera.props.bounds).toEqual([-72.15, -39.75, -72.08, -39.68]);
  expect(camera.props.padding).toEqual({
    top: 40,
    bottom: 40,
    left: 40,
    right: 40,
  });
  expect(camera.props.duration).toBe(500);

  const lakeSource = screen
    .getAllByTestId('map-source')
    .find((source) => source.props.id === 'selected-lake');
  expect(lakeSource?.props.data).toEqual(panguipulliFeature);

  const layers = screen.getAllByTestId('map-layer');
  expect(
    layers.some(
      (layer) => layer.props.id === 'lake-fill' && layer.props.type === 'fill',
    ),
  ).toBe(true);
  expect(
    layers.some(
      (layer) =>
        layer.props.id === 'lake-outline' && layer.props.type === 'line',
    ),
  ).toBe(true);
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
