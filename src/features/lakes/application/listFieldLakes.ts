import type { Lake, LakeFilters, LakeListResponse } from '../domain/types';
import { isEvaluationLake } from '../domain/fieldCatalog';
import { normalizeLakeFilters } from './lakeFilters';

type LakeListReader = (
  filters: LakeFilters,
  signal?: AbortSignal,
) => Promise<LakeListResponse>;

// Read a bounded, consistent snapshot before calculating pages. Filtering only
// the displayed API page would hide field records behind evaluation records.
export async function listFieldLakes(
  read: LakeListReader,
  filters: LakeFilters = {},
  signal?: AbortSignal,
): Promise<LakeListResponse> {
  const normalized = normalizeLakeFilters(filters);
  const collected: Lake[] = [];
  const ids = new Set<string>();
  let expectedTotal: number | undefined;
  let expectedPageSize: number | undefined;
  for (let page = 1; page <= 50; page++) {
    if (signal?.aborted) throw new Error('Consulta cancelada.');
    const result = await read({ ...normalized, page }, signal);
    if (signal?.aborted) throw new Error('Consulta cancelada.');
    expectedTotal ??= result.total;
    expectedPageSize ??= result.page_size;
    if (
      result.page !== page ||
      result.total !== expectedTotal ||
      result.page_size !== expectedPageSize ||
      result.total > 1000 ||
      result.items.length > result.page_size
    ) {
      throw new Error('El catálogo cambió o no se pudo consultar completo.');
    }
    for (const lake of result.items) {
      const id = lake.id.toLowerCase();
      if (ids.has(id))
        throw new Error('El catálogo contiene lagos duplicados.');
      ids.add(id);
      collected.push(lake);
    }
    if (collected.length > expectedTotal) {
      throw new Error(
        'El catálogo contiene más registros que el total informado.',
      );
    }
    if (collected.length === expectedTotal) {
      const field = collected.filter((lake) => !isEvaluationLake(lake));
      const start = (normalized.page - 1) * normalized.page_size;
      return {
        items: field.slice(start, start + normalized.page_size),
        total: field.length,
        page: normalized.page,
        page_size: normalized.page_size,
      };
    }
    if (result.items.length < result.page_size) {
      throw new Error('El catálogo devolvió una página incompleta.');
    }
  }
  throw new Error('El catálogo supera el límite de consulta de esta versión.');
}
