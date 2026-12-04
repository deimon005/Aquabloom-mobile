import {
  fetchLakeDetail,
  fetchStations,
  parseLakeDetail,
  parseStationsForLake,
} from '../data/catalogApi';
import { lakeDetailQueryOptions } from '../application/useLakeDetail';
import { stationsQueryOptions } from '../application/useStations';
import { lake, lakeId, station, stationId } from './fixtures';

it('loads and validates lake detail with cancellation', async () => {
  const request = jest.fn(async () => lake);
  const controller = new AbortController();
  await expect(
    fetchLakeDetail(lakeId, controller.signal, request),
  ).resolves.toEqual(lake);
  expect(request).toHaveBeenCalledWith('/lakes/' + lakeId, {
    signal: controller.signal,
  });
});

it('preserves live stations_count and normalizes nullable detail geometry', () => {
  const liveDetail = {
    ...lake,
    stations_count: 3,
  };
  expect(parseLakeDetail(lakeId, liveDetail)).toEqual(liveDetail);
  expect(parseLakeDetail(lakeId, { ...lake, geom: null })).toEqual({
    ...lake,
    geom: {},
  });
});

it('loads stations from the existing lake endpoint and preserves GeoJsonPoint and legacy null points', async () => {
  const liveStation = {
    ...station,
    id: stationId,
    description: null,
    point: { type: 'Point' as const, coordinates: [-72.235, -39.245] },
  };
  const request = jest.fn(async () => [liveStation, station]);
  await expect(fetchStations(lakeId, undefined, request)).resolves.toEqual([
    liveStation,
    station,
  ]);
  expect(request).toHaveBeenCalledWith('/lakes/' + lakeId + '/stations', {
    signal: undefined,
  });
  expect(parseStationsForLake(lakeId, [station])).toEqual([station]);
});
it('serializes optional station status filtering using status_filter', async () => {
  const request = jest.fn(async () => []);
  await expect(
    fetchStations(lakeId, undefined, request, { status: ' inactive ' }),
  ).resolves.toEqual([]);
  expect(request).toHaveBeenCalledWith(
    `/lakes/${lakeId}/stations?status_filter=inactive`,
    { signal: undefined },
  );
});

it('rejects detail from a different UUID, including when parsing cached data', async () => {
  const differentLake = { ...lake, id: station.id };
  await expect(
    fetchLakeDetail(lakeId, undefined, async () => differentLake),
  ).rejects.toThrow('otro lago');
  expect(() => parseLakeDetail(lakeId, differentLake)).toThrow('otro lago');
});

it('rejects malformed responses, mismatched lake IDs and stations belonging to another lake', async () => {
  await expect(
    fetchLakeDetail(lakeId, undefined, async () => ({ name: 'bad' })),
  ).rejects.toThrow();
  await expect(
    fetchLakeDetail(lakeId, undefined, async () => ({
      ...lake,
      id: '99999999-9999-4999-8999-999999999999',
    })),
  ).rejects.toThrow('otro lago');
  await expect(
    fetchStations(lakeId, undefined, async () => [
      { ...station, lake_id: station.id },
    ]),
  ).rejects.toThrow('otro lago');
});
it('accepts published lake detail including optional stations_count and uppercase UUID normalization', async () => {
  const detailWithCount = { ...lake, stations_count: 3 };
  const request = jest.fn(async () => detailWithCount);
  await expect(
    fetchLakeDetail(lakeId.toUpperCase(), undefined, request),
  ).resolves.toEqual(detailWithCount);
  expect(request).toHaveBeenCalledWith('/lakes/' + lakeId, {
    signal: undefined,
  });
});
it('rejects invalid identifiers before making requests', async () => {
  const request = jest.fn();
  await expect(
    fetchLakeDetail('../other', undefined, request),
  ).rejects.toThrow();
  expect(request).not.toHaveBeenCalled();
  expect(lakeDetailQueryOptions('').enabled).toBe(false);
  expect(stationsQueryOptions('').enabled).toBe(false);
});

it('separates detail and station caches and forwards the query signal', async () => {
  const controller = new AbortController();
  const detailLoader = jest.fn(async () => lake);
  const stationsLoader = jest.fn(async () => [station]);
  const detail = lakeDetailQueryOptions(lakeId, detailLoader);
  const stations = stationsQueryOptions(lakeId, stationsLoader);
  expect(detail.queryKey).not.toEqual(stations.queryKey);
  await detail.queryFn({ signal: controller.signal } as never);
  await stations.queryFn({ signal: controller.signal } as never);
  expect(detailLoader).toHaveBeenCalledWith(lakeId, controller.signal);
  expect(stationsLoader).toHaveBeenCalledWith(lakeId, controller.signal);
});

it('reports missing API configuration', async () => {
  await expect(fetchLakeDetail(lakeId, undefined, null)).rejects.toThrow(
    'EXPO_PUBLIC_API_URL',
  );
  await expect(fetchStations(lakeId, undefined, null)).rejects.toThrow(
    'EXPO_PUBLIC_API_URL',
  );
});
