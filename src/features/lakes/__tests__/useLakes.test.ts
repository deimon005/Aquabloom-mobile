import { lakeKeys, lakesQueryOptions } from '../application/useLakes';
import { catalogCache } from '../../offline/data/catalogCache';
import { onlineManager } from '@tanstack/react-query';
import type { LakeListResponse } from '../domain/types';
import { lakeId } from './fixtures';

const response: LakeListResponse = {
  items: [],
  page: 1,
  page_size: 20,
  total: 0,
};

describe('useLakes', () => {
  afterEach(() => {
    jest.restoreAllMocks();
    onlineManager.setOnline(true);
  });

  it('incluye los filtros normalizados en la queryKey', () => {
    expect(lakeKeys.list({ search: '  Ranco ', page: 2 })).toEqual([
      'lakes',
      'field-list-v2',
      {
        search: 'Ranco',
        region: undefined,
        page: 2,
        page_size: 20,
      },
    ]);
  });

  it('propaga AbortSignal desde React Query hasta el cliente', async () => {
    const loader = jest.fn(async () => response);
    const controller = new AbortController();
    const options = lakesQueryOptions({ region: 'Los Lagos' }, loader);

    await options.queryFn({ signal: controller.signal } as never);

    expect(loader).toHaveBeenCalledWith(
      {
        search: undefined,
        region: 'Los Lagos',
        page: 1,
        page_size: 20,
      },
      controller.signal,
    );
  });

  it('preserva datos heredados válidos en caché SQLite sin stations_count', async () => {
    const legacyCached = {
      items: [
        {
          id: lakeId,
          name: 'Lago Ranco',
          region: 'Los Ríos',
          status: 'active',
          description: 'Entrada heredada',
        },
      ],
      page: 1,
      page_size: 20,
      total: 1,
    };
    onlineManager.setOnline(false);
    jest
      .spyOn(catalogCache, 'read')
      .mockResolvedValue({ data: legacyCached, savedAt: 1700000000000 });
    const loader = jest.fn(async () => response);
    const options = lakesQueryOptions({}, loader);

    const result = await options.queryFn({
      signal: new AbortController().signal,
    } as never);

    expect(result.source).toBe('cache');
    expect(result.data).toEqual(legacyCached);
    expect(loader).not.toHaveBeenCalled();
  });
});
