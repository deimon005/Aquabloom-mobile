import { z } from 'zod';
import { catalogId } from '../../../../domain/catalogId';
import type { components } from '../../../../types/scientific.proposal.generated';
import type { ScientificJob } from '../../domain/job';
import { scientificJobStatuses, scientificJobTypes } from '../../domain/job';

// JobStatus publicado en GET /api/v1/executions/{job_id}.
const gatewayJobSchema = z.object({
  job_id: catalogId,
  job_type: z.enum(scientificJobTypes),
  status: z.enum(scientificJobStatuses),
  config: z.record(z.string(), z.unknown()),
  result: z.record(z.string(), z.unknown()).nullable().optional(),
  traceability_evidence: z
    .record(z.string(), z.unknown())
    .nullable()
    .optional(),
  dataset_version_id: catalogId.nullable().optional(),
  model_version_id: catalogId.nullable().optional(),
  scene_id: catalogId.nullable().optional(),
  requested_by: catalogId.nullable().optional(),
  error_message: z.string().nullable().optional(),
  created_at: z.iso.datetime({ offset: true }),
  started_at: z.iso.datetime({ offset: true }).nullable().optional(),
  completed_at: z.iso.datetime({ offset: true }).nullable().optional(),
  updated_at: z.iso.datetime({ offset: true }).nullable().optional(),
}) satisfies z.ZodType<components['schemas']['JobStatus']>;

// Esquema local para fixtures sintéticos del modo demostración.
const demoScientificJobSchema = z.object({
  id: catalogId,
  status: z.enum(scientificJobStatuses),
  updated_at: z.iso.datetime({ offset: true }).nullable(),
  progress: z.number().finite().min(0).max(100).nullable().optional(),
  error_message: z.string().nullable().optional(),
});

export function parseGatewayJob(id: string, value: unknown): ScientificJob {
  const job = gatewayJobSchema.parse(value);
  if (job.job_id.toLowerCase() !== id.toLowerCase()) {
    throw new Error('La respuesta corresponde a otro trabajo.');
  }
  return {
    id: job.job_id,
    job_type: job.job_type,
    status: job.status,
    created_at: job.created_at,
    started_at: job.started_at ?? null,
    completed_at: job.completed_at ?? null,
    updated_at: job.updated_at ?? null,
  };
}

export function parseScientificJob(id: string, value: unknown): ScientificJob {
  const job = demoScientificJobSchema.parse(value);
  if (job.id.toLowerCase() !== id.toLowerCase()) {
    throw new Error('La respuesta corresponde a otro trabajo.');
  }
  return job;
}
