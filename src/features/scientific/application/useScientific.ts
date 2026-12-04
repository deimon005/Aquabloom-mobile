import { useConnectivity } from '../../../providers/ConnectivityProvider';
import { ApiError, NetworkError } from '../../../infrastructure/http/http';
import { loadCachedCatalog } from '../../offline/data/cache';
import { catalogCache } from '../../offline/data/catalogCache';
import { parseLakeEstimates } from '../data/dto/estimateDto';
import type { EstimateRequestOptions } from '../data/estimatesApi';
import { onlineManager, useQuery } from '@tanstack/react-query';
import { env } from '../../../config/env';
import { useCurrentUser } from '../../auth/application/useCurrentUser';
import { isCatalogId } from '../../../domain/catalogId';
import {
  loadEstimates,
  loadJob,
  type ScientificSource,
} from './scientificSource';

export function useEstimates(
  lakeId: string,
  source: ScientificSource,
  options: EstimateRequestOptions = {},
) {
  const { user } = useCurrentUser();
  const connectivity = useConnectivity();
  const includeSatellite = Boolean(options.includeSatellite);
  const query = useQuery({
    queryKey: [
      'scientific',
      env.apiUrl,
      user?.id,
      source,
      'estimates',
      lakeId.toLowerCase(),
      includeSatellite,
    ],
    enabled: Boolean(user) && isCatalogId(lakeId) && source !== 'disabled',
    networkMode: 'always',
    refetchOnReconnect: 'always',
    queryFn: async ({ signal }) => {
      const load = () =>
        loadEstimates(source, lakeId, signal, { includeSatellite });
      if (!user) throw new ApiError(401, 'Sesión requerida.');
      if (source !== 'live') {
        return {
          data: await load(),
          source: 'demo' as const,
          savedAt: undefined,
        };
      }
      const id = lakeId.toLowerCase();
      return loadCachedCatalog({
        cache: catalogCache,
        scope: JSON.stringify([
          env.apiUrl ?? '',
          'scientific-estimates-v2',
          user.id,
          includeSatellite ? 'satellite' : 'historical',
        ]),
        key: id,
        load,
        parse: (value) => parseLakeEstimates(id, value),
        offline: !onlineManager.isOnline(),
        isNetworkError: (error) => error instanceof NetworkError,
        invalidateOnError: (error) =>
          error instanceof ApiError && [401, 403, 404].includes(error.status),
        signal,
      });
    },
    retry: false,
  });
  return {
    ...query,
    data: query.isError ? undefined : query.data?.data,
    savedAt: query.isError
      ? undefined
      : query.data?.source === 'cache' ||
          (query.data?.source === 'network' && connectivity === 'offline')
        ? query.data.savedAt
        : undefined,
  };
}
export function useScientificJob(jobId: string, source: ScientificSource) {
  const { user } = useCurrentUser();
  return useQuery({
    queryKey: [
      'scientific',
      env.apiUrl,
      user?.id,
      source,
      'job',
      jobId.toLowerCase(),
    ],
    // No published scientific-job route: only run queries in explicit demo mode.
    enabled: Boolean(user) && isCatalogId(jobId) && source === 'demo',
    networkMode: 'always',
    queryFn: ({ signal }) => loadJob(source, jobId, signal),
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    refetchInterval: false,
  });
}
