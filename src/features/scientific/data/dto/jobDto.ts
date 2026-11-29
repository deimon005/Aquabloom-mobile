import { z } from 'zod';
import { catalogId } from '../../../../domain/catalogId';
import type { components } from '../../../../types/scientific.proposal.generated';
import type { ScientificJob } from '../../domain/job';
import { scientificJobStatuses } from '../../domain/job';

const scientificJobSchema = z.object({
  id: catalogId,
  status: z.enum(scientificJobStatuses),
  updated_at: z.iso.datetime(),
  progress: z.number().finite().min(0).max(100).nullable().optional(),
  error_message: z.string().nullable().optional(),
}) satisfies z.ZodType<components['schemas']['ScientificJob']>;

export function parseScientificJob(id: string, value: unknown): ScientificJob {
  const job = scientificJobSchema.parse(value);
  if (job.id.toLowerCase() !== id) {
    throw new Error('La respuesta corresponde a otro trabajo.');
  }
  return job;
}

// JobStatus from GET /api/v1/executions/{job_id}.
const gatewayJobSchema = z.object({
  job_id: catalogId,
  job_type: z.enum(['training', 'modeling', 'estimation']),
  status: z.enum(['queued', 'running', 'completed', 'failed']),
  config: z.record(z.string(), z.unknown()),
  created_at: z.iso.datetime({ offset: true }),
  updated_at: z.iso.datetime({ offset: true }).nullish(),
});

export function parseGatewayJob(id: string, value: unknown): ScientificJob {
  const job = gatewayJobSchema.parse(value);
  if (job.job_id.toLowerCase() !== id.toLowerCase()) {
    throw new Error('La respuesta corresponde a otro trabajo.');
  }
  return {
    id: job.job_id,
    status: job.status,
    updated_at: job.updated_at ?? null,
  };
}
