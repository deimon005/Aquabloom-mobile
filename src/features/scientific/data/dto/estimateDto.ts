import { z } from 'zod';
import { catalogId } from '../../../../domain/catalogId';
import type { components } from '../../../../types/scientific.proposal.generated';
import type { EstimateListResponse } from '../../domain/estimate';

const estimatePointSchema = z.object({
  id: catalogId,
  lake_id: catalogId,
  point_id: z.string().min(1),
  latitude: z.number().finite().min(-90).max(90).nullable().optional(),
  longitude: z.number().finite().min(-180).max(180).nullable().optional(),
  value: z.number().finite(),
  unit: z.string().min(1),
  variable: z.string().min(1),
  observed_at: z.iso.datetime({ offset: true }),
  status: z.string().min(1),
  scene_id: z.string().nullable().optional(),
  model_id: z.string().nullable().optional(),
  model_version: z.string().nullable().optional(),
  dataset_id: z.string().nullable().optional(),
  dataset_version: z.string().nullable().optional(),
  warnings: z.array(z.string()),
  source: z.literal('satellite_acquisition').nullable().optional(),
  processing_version: z.string().nullable().optional(),
}) satisfies z.ZodType<components['schemas']['EstimatePoint']>;

const estimateListSchema = z.object({
  items: z.array(estimatePointSchema),
  measurements: z
    .array(z.record(z.string(), z.unknown()))
    .nullable()
    .optional(),
  model_status: z.literal('experimental'),
  scope: z.enum([
    'historical_dataset_points',
    'historical_and_satellite_points',
  ]),
}) satisfies z.ZodType<components['schemas']['EstimateListResponse']>;

export function parseLakeEstimates(
  lakeId: string,
  value: unknown,
): EstimateListResponse {
  const response = estimateListSchema.parse(value);
  const expectedLakeId = lakeId.toLowerCase();
  if (
    response.items.some((item) => item.lake_id.toLowerCase() !== expectedLakeId)
  ) {
    throw new Error('La respuesta contiene estimaciones de otro lago.');
  }
  return {
    items: response.items,
    model_status: response.model_status,
    scope: response.scope,
  };
}
