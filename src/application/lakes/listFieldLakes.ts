import { isEvaluationLake } from '../../domain/lakes/catalogOrigin';
import { normalizeLakeFilters } from '../../domain/lakes/lakeFilters';
import type {
  Lake,
  LakeFilters,
  LakeListResponse,
} from '../../domain/lakes/types';

type ReadPage = (
  filters: LakeFilters,
  signal?: AbortSignal,
) => Promise<LakeListResponse>;

// The current API mixes field records and marked evaluation fixtures. Filter
// before calculating UI pages so evaluation rows cannot displace real lakes.
export async function listFieldLakes(
  readPage: ReadPage,
  filters: LakeFilters = {},
  signal?: AbortSignal,
): Promise<LakeListResponse> {
  const normalized = normalizeLakeFilters(filters);
  const field: Lake[] = [];
  const seen = new Set<string>();
  const maxRecords = 1000;
  let expectedTotal: number | undefined;
  for (let page = 1; page <= 10; page++) {
    if (signal?.aborted)
      throw Object.assign(new Error('Consulta cancelada.'), {
        name: 'AbortError',
      });
    const response = await readPage(
      { ...normalized, page, page_size: 100 },
      signal,
    );
    if (signal?.aborted)
      throw Object.assign(new Error('Consulta cancelada.'), {
        name: 'AbortError',
      });
    if (
      response.page !== page ||
      response.total > maxRecords ||
      (expectedTotal !== undefined && expectedTotal !== response.total)
    ) {
      throw new Error(
        'El catálogo cambió o excede el límite de consulta. Reintenta.',
      );
    }
    expectedTotal = response.total;
    for (const lake of response.items) {
      if (seen.has(lake.id.toLowerCase()))
        throw new Error(
          'El catálogo contiene identidades duplicadas. Reintenta.',
        );
      seen.add(lake.id.toLowerCase());
      if (!isEvaluationLake(lake)) field.push(lake);
    }
    if (seen.size > response.total)
      throw new Error('El catálogo contiene un total incoherente. Reintenta.');
    if (seen.size === response.total) {
      const offset = (normalized.page - 1) * normalized.page_size;
      return {
        items: field.slice(offset, offset + normalized.page_size),
        page: normalized.page,
        page_size: normalized.page_size,
        total: field.length,
      };
    }
    if (!response.items.length) break;
  }
  throw new Error('No se pudo completar el catálogo. Reintenta.');
}
