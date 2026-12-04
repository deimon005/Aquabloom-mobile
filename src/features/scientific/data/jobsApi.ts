import { api } from '../../../infrastructure/http/api';
import { catalogId } from '../../../domain/catalogId';
import type { ScientificJob } from '../domain/job';
import { parseGatewayJob } from './dto/jobDto';
import type { ScientificRequester } from './estimatesApi';

// GET /api/v1/executions/{job_id} publicado en el Gateway (exige X-Organization-ID).
export async function fetchScientificJob(
  jobId: string,
  organizationId: string,
  signal?: AbortSignal,
  request: ScientificRequester | null = api,
): Promise<ScientificJob> {
  const id = catalogId.parse(jobId).toLowerCase();
  const organization = catalogId.parse(organizationId.trim()).toLowerCase();
  if (!request) {
    throw new Error('Configura EXPO_PUBLIC_API_URL para consultar trabajos.');
  }
  return parseGatewayJob(
    id,
    await request(`/executions/${id}`, {
      headers: { 'X-Organization-ID': organization },
      signal,
    }),
  );
}
