import {
  keepPreviousData,
  useQuery,
  type QueryFunctionContext,
} from '@tanstack/react-query';
import { normalizeLakeFilters } from './lakeFilters';
import { fetchLakes, parseLakeList } from '../data/lakesApi';
import type { LakeFilters } from '../domain/types';
import { cachedCatalog } from '../../offline/data/catalogCache';
import { catalogRetryDelay, shouldRetryCatalog } from './catalogRecovery';
import { listFieldLakes } from './listFieldLakes';
import { isEvaluationLake } from '../domain/fieldCatalog';

export const lakeKeys = {
  all: ['lakes'] as const,
  list: (filters: LakeFilters = {}) =>
    [...lakeKeys.all, 'field-list-v2', normalizeLakeFilters(filters)] as const,
};

export type LakesQueryKey = ReturnType<typeof lakeKeys.list>;
export type LakesLoader = typeof fetchLakes;

export function lakesQueryOptions(
  filters: LakeFilters = {},
  loader: LakesLoader = fetchLakes,
) {
  const normalizedFilters = normalizeLakeFilters(filters);
  const queryKey = lakeKeys.list(normalizedFilters);
  return {
    queryKey,
    networkMode: 'always' as const,
    refetchOnReconnect: 'always' as const,
    retry: shouldRetryCatalog,
    retryDelay: catalogRetryDelay,
    queryFn: ({ signal }: QueryFunctionContext<LakesQueryKey>) =>
      cachedCatalog(
        queryKey,
        () => listFieldLakes(loader, normalizedFilters, signal),
        (value) => {
          const list = parseLakeList(value);
          if (list.items.some(isEvaluationLake)) {
            throw new Error('La caché contiene registros de evaluación.');
          }
          return list;
        },
        signal,
      ),
    placeholderData: keepPreviousData,
  };
}

export function useLakes(filters: LakeFilters = {}) {
  const query = useQuery(lakesQueryOptions(filters));
  return {
    ...query,
    data: query.data?.data,
    isOffline: query.data?.source === 'cache',
    savedAt: query.data?.savedAt,
  };
}
