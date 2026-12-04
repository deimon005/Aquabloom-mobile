import { useConnectivity } from '../../../providers/ConnectivityProvider';
import { ApiError, NetworkError } from '../../../infrastructure/http/http';
import { loadCachedCatalog } from '../../offline/data/cache';
import { catalogCache } from '../../offline/data/catalogCache';
import { parseLakeEstimates } from '../data/dto/estimateDto';
import type { EstimateRequestOptions } from '../data/estimatesApi';
import { isActiveScientificJobStatus } from '../domain/job';
import { onlineManager, useQuery } from '@tanstack/react-query';
import { env } from '../../../config/env';
import { useCurrentUser } from '../../auth/application/useCurrentUser';
import { isCatalogId } from '../../../domain/catalogId';
import {
  loadEstimates,
  loadJob,
  normalizeOrganizationId,
  scientificApiEnabled,
  scientificJobOrganizationId,
  type ScientificSource,
} from './scientificSource';

export const SCIENTIFIC_JOB_POLL_INTERVAL_MS = 5_000;
export const SCIENTIFIC_JOB_MAX_POLL_UPDATES = 30;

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
    enabled:
      Boolean(user) &&
      isCatalogId(lakeId) &&
      (source === 'demo' || (source === 'live' && scientificApiEnabled)),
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
          env.apiUrl,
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
    data: query.data?.data,
    savedAt:
      query.data?.source === 'cache' ||
      (query.data?.source === 'network' && connectivity === 'offline')
        ? query.data.savedAt
        : undefined,
  };
}

export function useScientificJob(
  jobId: string,
  source: ScientificSource,
  organizationId: string | undefined = scientificJobOrganizationId,
) {
  const { user } = useCurrentUser();
  const normalizedOrganization =
    source === 'live' && scientificApiEnabled
      ? normalizeOrganizationId(organizationId)
      : undefined;
  return useQuery({
    queryKey: [
      'scientific',
      env.apiUrl,
      user?.id,
      source,
      'job',
      jobId.toLowerCase(),
      normalizedOrganization,
    ],
    enabled:
      Boolean(user) &&
      isCatalogId(jobId) &&
      (source === 'demo' ||
        (source === 'live' && Boolean(normalizedOrganization))),
    gcTime: source === 'live' ? 0 : undefined,
    networkMode: source === 'demo' ? 'always' : 'online',
    queryFn: ({ signal }) =>
      loadJob(source, jobId, signal, normalizedOrganization),
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: (query) => {
      if (source !== 'live') return false;
      if (query.state.status === 'error') {
        return query.state.error instanceof NetworkError;
      }
      return query.state.data &&
        isActiveScientificJobStatus(query.state.data.status)
        ? 'always'
        : false;
    },
    refetchInterval: ({ state }) => {
      if (
        source !== 'live' ||
        state.status === 'error' ||
        state.dataUpdateCount >= SCIENTIFIC_JOB_MAX_POLL_UPDATES
      ) {
        return false;
      }
      return state.data && isActiveScientificJobStatus(state.data.status)
        ? SCIENTIFIC_JOB_POLL_INTERVAL_MS
        : false;
    },
  });
}
