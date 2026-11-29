import { useConnectivity } from '../../../providers/ConnectivityProvider';
import { ApiError, NetworkError } from '../../../infrastructure/http/http';
import { loadCachedCatalog } from '../../offline/data/cache';
import { catalogCache } from '../../offline/data/catalogCache';
import { parseLakeEstimates } from '../data/dto/estimateDto';
import { onlineManager, useQuery } from '@tanstack/react-query';
import { env } from '../../../config/env';
import { useCurrentUser } from '../../auth/application/useCurrentUser';
import { isCatalogId } from '../../../domain/catalogId';
import {
  loadEstimates,
  loadJob,
  scientificJobOrganizationId,
  type ScientificSource,
} from './scientificSource';

export function useEstimates(lakeId: string, source: ScientificSource) {
  const { user } = useCurrentUser();
  const connectivity = useConnectivity();
  const query = useQuery({
    queryKey: [
      'scientific',
      env.apiUrl,
      user?.id,
      source,
      'estimates',
      lakeId.toLowerCase(),
    ],
    enabled: Boolean(user) && isCatalogId(lakeId) && source !== 'disabled',
    networkMode: 'always',
    refetchOnReconnect: 'always',
    queryFn: async ({ signal }) => {
      const load = () => loadEstimates(source, lakeId, signal);
      if (!user) throw new ApiError(401, 'Sesión requerida.');
      if (source !== 'proposal') {
        return {
          data: await load(),
          source: 'demo' as const,
          savedAt: undefined,
        };
      }
      const id = lakeId.toLowerCase();
      return loadCachedCatalog({
        cache: catalogCache,
        scope: JSON.stringify([env.apiUrl, 'scientific-estimates-v1', user.id]),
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
    data: query.data?.data,
    savedAt:
      query.data?.source === 'cache' ||
      (query.data?.source === 'network' && connectivity === 'offline')
        ? query.data.savedAt
        : undefined,
  };
}
export function useScientificJob(jobId: string, source: ScientificSource) {
  const { user } = useCurrentUser();
  const organization =
    source === 'proposal' ? scientificJobOrganizationId : undefined;
  return useQuery({
    queryKey: [
      'scientific',
      env.apiUrl,
      user?.id,
      source,
      'job',
      jobId.toLowerCase(),
      organization,
    ],
    enabled:
      Boolean(user) &&
      isCatalogId(jobId) &&
      (source === 'demo' || Boolean(organization)),
    gcTime: source === 'proposal' ? 0 : undefined,
    networkMode: source === 'demo' ? 'always' : 'online',
    queryFn: ({ signal }) => loadJob(source, jobId, signal),
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    refetchInterval: ({ state }) => {
      if (source !== 'proposal' || state.status === 'error') return false;
      return state.data?.status === 'queued' || state.data?.status === 'running'
        ? 5_000
        : false;
    },
  });
}
