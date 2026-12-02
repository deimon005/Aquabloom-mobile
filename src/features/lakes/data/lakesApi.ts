import { api } from '../../../infrastructure/http/api';
import {
  hasValidLakeSearch,
  InvalidLakeFilterError,
  normalizeLakeFilters,
  serializeLakeFilters,
} from '../application/lakeFilters';
import type { LakeFilters, LakeListResponse } from '../domain/types';
import { lakeListSchema } from './dto/catalogSchemas';

export type LakesRequester = (
  path: string,
  init?: RequestInit,
) => Promise<unknown>;

export function parseLakeList(value: unknown): LakeListResponse {
  return lakeListSchema.parse(value);
}

export async function fetchLakes(
  filters: LakeFilters = {},
  signal?: AbortSignal,
  request: LakesRequester | null = api,
): Promise<LakeListResponse> {
  const normalized = normalizeLakeFilters(filters);
  if (!hasValidLakeSearch(normalized.search)) {
    throw new InvalidLakeFilterError();
  }
  if (!request) {
    throw new Error(
      'Configura EXPO_PUBLIC_API_URL para consultar el catálogo de lagos.',
    );
  }
  const query = serializeLakeFilters(normalized);
  return parseLakeList(await request(`/lakes?${query}`, { signal }));
}
