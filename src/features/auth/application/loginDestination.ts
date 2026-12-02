import { isCatalogId } from '../../../domain/catalogId';

// Only known internal destinations may be supplied through a deep link.
export function loginDestination(value: string | string[] | undefined) {
  if (typeof value === 'string') {
    const estimates =
      /^\/lakes\/([^/?]+)\/estimates(?:\/([^/?]+))?(?:\?(demo|include_satellite)=1)?$/.exec(
        value,
      );
    if (estimates && isCatalogId(estimates[1])) {
      const params = {
        id: estimates[1],
        ...(estimates[3] ? { [estimates[3]]: '1' } : {}),
      };
      if (!estimates[2])
        return {
          pathname: '/lakes/[id]/estimates' as const,
          params,
        };
      if (isCatalogId(estimates[2]))
        return {
          pathname: '/lakes/[id]/estimates/[estimateId]' as const,
          params: { ...params, estimateId: estimates[2] },
        };
    }
    const job = /^\/scientific\/jobs\/([^/?]+)(\?demo=1)?$/.exec(value);
    if (job && isCatalogId(job[1]))
      return {
        pathname: '/scientific/jobs/[jobId]' as const,
        params: { jobId: job[1], ...(job[2] ? { demo: '1' } : {}) },
      };
    const match = /^\/lakes\/([^/]+)\/observations$/.exec(value);
    if (match && isCatalogId(match[1]))
      return {
        pathname: '/lakes/[id]/observations' as const,
        params: { id: match[1] },
      };
  }
  return value === '/profile' ? ('/profile' as const) : ('/' as const);
}
