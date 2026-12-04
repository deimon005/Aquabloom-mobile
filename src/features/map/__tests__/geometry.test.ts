import {
  capturedLocationFeature,
  estimateFeatures,
  lakeFeature,
  lakeBounds,
  lakeWithCaptureBounds,
  mapBoundsPadding,
  stationFeatures,
} from '../domain/geometry';
import { lake, station } from '../../lakes/__tests__/fixtures';
import type { EstimatePoint } from '../../scientific/domain/estimate';

it('maps only valid estimate coordinates and retains the result identifier', () => {
  const estimate: EstimatePoint = {
    id: '22222222-2222-4222-8222-222222222222',
    lake_id: lake.id,
    point_id: 'P-01',
    longitude: -72.1,
    latitude: -39.3,
    value: 4.2,
    unit: 'mg/m³',
    variable: 'chlorophyll-a',
    observed_at: '2026-10-14T12:30:00Z',
    status: 'experimental',
    warnings: [],
  };
  const result = estimateFeatures(
    [
      estimate,
      { ...estimate, id: 'missing', longitude: null },
      { ...estimate, id: 'invalid', latitude: 120 },
      { ...estimate, id: 'other-lake', lake_id: 'another-lake' },
    ],
    lake.id,
  );
  expect(result.features).toHaveLength(1);
  expect(result.features[0].properties).toEqual({
    id: estimate.id,
    pointId: 'P-01',
  });
  expect(result.features[0].geometry.coordinates).toEqual([-72.1, -39.3]);
});

it('retains station IDs and excludes invalid points and stations from other lakes', () => {
  const valid = {
    ...station,
    point: { type: 'Point', coordinates: [-72, -39] },
  };
  const result = stationFeatures(
    [
      valid,
      { ...valid, id: 'other', lake_id: 'other-lake' },
      { ...station, id: 'missing' },
      {
        ...valid,
        id: 'invalid',
        point: { type: 'Point', coordinates: [-72, 120] },
      },
    ],
    lake.id,
  );
  expect(result.features).toHaveLength(1);
  expect(result.features[0].id).toBe(station.id);
  expect(result.features[0].geometry.coordinates).toEqual([-72, -39]);
  expect(stationFeatures([valid], 'other-lake').features).toEqual([]);
});

const ring = [
  [-72, -39],
  [-71, -39],
  [-71, -38],
  [-72, -39],
];
it('preserves polygon holes and stable identifiers, and calculates camera bounds', () => {
  const feature = lakeFeature({
    ...lake,
    geom: { type: 'Polygon', coordinates: [ring, ring] },
  });
  expect(feature?.geometry.coordinates).toEqual([ring, ring]);
  expect(feature?.id).toBe(lake.id);
  expect(lakeBounds(feature!)).toEqual([-72, -39, -71, -38]);
});
it('accepts multi-polygons', () => {
  expect(
    lakeFeature({
      ...lake,
      geom: { type: 'MultiPolygon', coordinates: [[ring], [ring]] },
    })?.geometry.type,
  ).toBe('MultiPolygon');
});
it.each([
  {},
  { type: 'Point', coordinates: [-72, -39] },
  { type: 'Polygon', coordinates: [] },
  { type: 'Polygon', coordinates: [[]] },
  { type: 'MultiPolygon', coordinates: [[ring], [[]]] },
  {
    type: 'Polygon',
    coordinates: [
      [
        [-72, -39],
        [-71, -39],
        [-71, -38],
        [-72, -38],
      ],
    ],
  },
  {
    type: 'Polygon',
    coordinates: [
      [
        [200, -39],
        [-71, -39],
        [-71, -38],
        [200, -39],
      ],
    ],
  },
  {
    type: 'Polygon',
    coordinates: [
      [
        [NaN, -39],
        [-71, -39],
        [-71, -38],
        [NaN, -39],
      ],
    ],
  },
])('rejects invalid geometry without crashing the map', (geom) => {
  expect(lakeFeature({ ...lake, geom })).toBeNull();
});

it('scales map bounds padding to the available viewport height without starving compact layouts', () => {
  expect(mapBoundsPadding()).toEqual({
    top: 40,
    right: 40,
    bottom: 40,
    left: 40,
  });
  expect(mapBoundsPadding({ width: 411, height: 398 })).toEqual({
    top: 40,
    right: 40,
    bottom: 40,
    left: 40,
  });
  expect(mapBoundsPadding({ width: 411, height: 126 })).toEqual({
    top: 15,
    right: 40,
    bottom: 15,
    left: 40,
  });
  expect(mapBoundsPadding({ width: 60, height: 50 })).toEqual({
    top: 8,
    right: 8,
    bottom: 8,
    left: 8,
  });
});

it('validates captured coordinates and combines Polygon/MultiPolygon bounds with capture (AQU-333)', () => {
  const polyFeature = lakeFeature({
    ...lake,
    geom: { type: 'Polygon', coordinates: [ring] },
  });
  const multiFeature = lakeFeature({
    ...lake,
    geom: {
      type: 'MultiPolygon',
      coordinates: [
        [ring],
        [
          [
            [-72.5, -39.5],
            [-72.2, -39.5],
            [-72.2, -39.2],
            [-72.5, -39.5],
          ],
        ],
      ],
    },
  });
  const inside = capturedLocationFeature({ latitude: -38.5, longitude: -71.5 });
  const southwest = capturedLocationFeature({
    latitude: -39.8,
    longitude: -72.5,
  });
  const northeast = capturedLocationFeature({
    latitude: -37.9,
    longitude: -70.8,
  });

  expect(inside).toEqual({
    type: 'Feature',
    properties: { kind: 'captured-location' },
    geometry: { type: 'Point', coordinates: [-71.5, -38.5] },
  });
  expect(lakeWithCaptureBounds(polyFeature, null)).toEqual([
    -72, -39, -71, -38,
  ]);
  expect(lakeWithCaptureBounds(polyFeature, inside)).toEqual([
    -72, -39, -71, -38,
  ]);
  expect(lakeWithCaptureBounds(polyFeature, southwest)).toEqual([
    -72.5, -39.8, -71, -38,
  ]);
  expect(lakeWithCaptureBounds(multiFeature, northeast)).toEqual([
    -72.5, -39.5, -70.8, -37.9,
  ]);
  expect(lakeWithCaptureBounds(null, southwest)).toBeUndefined();
});

it.each([
  null,
  undefined,
  { latitude: Number.NaN, longitude: -72.3 },
  { latitude: -39.6, longitude: Number.POSITIVE_INFINITY },
  { latitude: -39.6, longitude: Number.NEGATIVE_INFINITY },
  { latitude: 95, longitude: -72.3 },
  { latitude: -91, longitude: -72.3 },
  { latitude: -39.6, longitude: -181 },
  { latitude: -39.6, longitude: 181 },
])('rejects invalid captured coordinates (%j)', (invalidLocation) => {
  expect(capturedLocationFeature(invalidLocation)).toBeNull();
});
