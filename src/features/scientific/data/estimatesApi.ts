import { api } from '../../../infrastructure/http/api';
import { catalogId } from '../../../domain/catalogId';
import type { EstimateListResponse } from '../domain/estimate';
import { parseLakeEstimates } from './dto/estimateDto';

export type ScientificRequester = (
  path: string,
  init?: RequestInit,
) => Promise<unknown>;

export type EstimateRequestOptions = {
  includeSatellite?: boolean;
};

// GET /api/v1/lakes/{lake_id}/estimates publicado con parámetro optativo include_satellite.
export async function fetchLakeEstimates(
  lakeId: string,
  signal?: AbortSignal,
  request: ScientificRequester | null = api,
  options: EstimateRequestOptions = {},
): Promise<EstimateListResponse> {
  const id = catalogId.parse(lakeId).toLowerCase();
  if (!request) {
    throw new Error(
      'Configura EXPO_PUBLIC_API_URL para consultar estimaciones.',
    );
  }
  const query = options.includeSatellite ? '?include_satellite=true' : '';
  return parseLakeEstimates(
    id,
    await request(`/lakes/${id}/estimates${query}`, { signal }),
  );
}
