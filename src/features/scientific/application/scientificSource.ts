import {
  fetchLakeEstimates,
  type EstimateRequestOptions,
} from '../data/estimatesApi';
import { fetchScientificJob } from '../data/jobsApi';
import { parseLakeEstimates } from '../data/dto/estimateDto';
import type { EstimatePoint } from '../domain/estimate';
import { parseScientificJob } from '../data/dto/jobDto';
import { scientificJobStatuses } from '../domain/job';
import { catalogId } from '../../../domain/catalogId';
import { androidQa } from '../../../config/androidQa';

export type ScientificSource = 'disabled' | 'live' | 'demo';
// Live estimates are on by default via explicit 'false' opt-out, except in Android QA.
export const scientificApiEnabled =
  !androidQa && process.env.EXPO_PUBLIC_SCIENTIFIC_API_ENABLED !== 'false';

export function normalizeOrganizationId(
  organizationId?: string,
): string | undefined {
  if (androidQa) return undefined;
  const parsed = catalogId.safeParse(organizationId?.trim());
  return parsed.success ? parsed.data.toLowerCase() : undefined;
}

// Selects a staging organization UUID for GET /api/v1/executions/{job_id}; the Gateway still checks membership.
export const scientificJobOrganizationId = normalizeOrganizationId(
  process.env.EXPO_PUBLIC_SCIENTIFIC_JOB_ORGANIZATION_ID,
);

export function scientificSource(demo: unknown): ScientificSource {
  return demo === '1' ? 'demo' : scientificApiEnabled ? 'live' : 'disabled';
}

export function scientificJobSource(
  demo: unknown,
  organizationId: string | undefined = scientificJobOrganizationId,
): ScientificSource {
  if (demo === '1') return 'demo';
  return scientificApiEnabled && normalizeOrganizationId(organizationId)
    ? 'live'
    : 'disabled';
}

export const demoEstimateId = '22222222-2222-4222-8222-222222222222';
export const demoJobIds = scientificJobStatuses.map(
  (_, index) => `44444444-4444-4444-8444-44444444444${index}`,
);
function demoEstimate(lakeId: string): EstimatePoint {
  return {
    id: demoEstimateId,
    lake_id: lakeId,
    point_id: 'P-DEMO-01',
    value: 4.2,
    unit: 'mg/m³',
    variable: 'chlorophyll-a',
    observed_at: '2026-10-21T12:30:00Z',
    status: 'experimental',
    scene_id: 'scene-demo',
    model_id: 'model-demo',
    model_version: '0.0-demo',
    dataset_id: null,
    dataset_version: null,
    warnings: [
      'Ejemplo sintético para demostrar la interfaz; no usar como dato ambiental.',
    ],
  };
}
export async function loadEstimates(
  source: ScientificSource,
  lakeId: string,
  signal?: AbortSignal,
  options: EstimateRequestOptions = {},
) {
  const id = catalogId.parse(lakeId).toLowerCase();
  if (signal?.aborted) throw new Error('Consulta cancelada.');
  if (source === 'demo')
    return parseLakeEstimates(id, {
      items: [demoEstimate(id)],
      model_status: 'experimental',
      scope: 'historical_dataset_points',
    });
  if (source === 'live') {
    return options.includeSatellite
      ? fetchLakeEstimates(id, signal, undefined, { includeSatellite: true })
      : fetchLakeEstimates(id, signal);
  }
  throw new Error('Consulta científica deshabilitada.');
}
export async function loadJob(
  source: ScientificSource,
  jobId: string,
  signal?: AbortSignal,
  organizationId: string | undefined = scientificJobOrganizationId,
) {
  const id = catalogId.parse(jobId).toLowerCase();
  if (signal?.aborted) throw new Error('Consulta cancelada.');
  if (source === 'demo') {
    const index = demoJobIds.indexOf(id);
    if (index < 0) throw new Error('Trabajo de demostración inexistente.');
    const status = scientificJobStatuses[index];
    return parseScientificJob(id, {
      id,
      status,
      updated_at: '2026-10-21T12:35:00Z',
      ...(status === 'running' ? { progress: 30 } : {}),
    });
  }
  if (source === 'live') {
    const resolvedOrganization = normalizeOrganizationId(organizationId);
    if (!resolvedOrganization) {
      throw new Error(
        'Configura un contexto de organización válido para consultar trabajos científicos.',
      );
    }
    return fetchScientificJob(id, resolvedOrganization, signal);
  }
  throw new Error('Consulta científica deshabilitada.');
}
