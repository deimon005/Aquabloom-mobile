import { ApiError, createHttpClient } from '../../../infrastructure/http/http';
import { fetchScientificJob } from '../data/jobsApi';
import { parseGatewayJob, parseScientificJob } from '../data/dto/jobDto';
import {
  activeScientificJobStatuses,
  isActiveScientificJobStatus,
  scientificJobStatuses,
  scientificJobTypes,
} from '../domain/job';

const jobId = '44444444-4444-4444-8444-444444444444';
const organizationId = '11111111-1111-4111-8111-111111111111';
const gatewayJob = {
  job_id: jobId,
  job_type: 'estimation' as const,
  status: 'running' as const,
  config: { model_id: 'model-1', scene_id: 'scene-1' },
  result: null,
  traceability_evidence: null,
  dataset_version_id: null,
  model_version_id: null,
  scene_id: null,
  requested_by: null,
  error_message: null,
  created_at: '2026-10-06T12:29:00+00:00',
  started_at: '2026-10-06T12:29:30+00:00',
  completed_at: null,
  updated_at: null,
};

it.each(scientificJobStatuses)(
  'reconoce el estado %s en Gateway y demo',
  (status) => {
    expect(parseGatewayJob(jobId, { ...gatewayJob, status }).status).toBe(
      status,
    );
    expect(
      parseScientificJob(jobId, {
        id: jobId,
        status,
        updated_at: '2026-10-06T12:30:00Z',
      }).status,
    ).toBe(status);
    expect(isActiveScientificJobStatus(status)).toBe(
      (activeScientificJobStatuses as readonly string[]).includes(status),
    );
  },
);

it.each(scientificJobTypes)(
  'acepta el tipo de trabajo %s del Gateway',
  (jobType) => {
    expect(
      parseGatewayJob(jobId, { ...gatewayJob, job_type: jobType }).job_type,
    ).toBe(jobType);
  },
);

it('consulta un trabajo existente en /executions/{job_id} con X-Organization-ID sin filtrar error_message', async () => {
  const request = jest.fn(async () => ({
    ...gatewayJob,
    error_message: 'internal postgres trace',
    result: { internal_path: '/var/data/model.bin' },
    traceability_evidence: { host: 'worker-01' },
  }));
  const controller = new AbortController();

  await expect(
    fetchScientificJob(
      jobId.toUpperCase(),
      ` ${organizationId.toUpperCase()} `,
      controller.signal,
      request,
    ),
  ).resolves.toEqual({
    id: jobId,
    job_type: 'estimation',
    status: 'running',
    created_at: '2026-10-06T12:29:00+00:00',
    started_at: '2026-10-06T12:29:30+00:00',
    completed_at: null,
    updated_at: null,
  });
  expect(request).toHaveBeenCalledTimes(1);
  expect(request).toHaveBeenCalledWith(`/executions/${jobId}`, {
    headers: { 'X-Organization-ID': organizationId },
    signal: controller.signal,
  });
});

it('rechaza identificadores inválidos, encabezados manipulados o respuestas de otro trabajo', async () => {
  const request = jest.fn();
  await expect(
    fetchScientificJob('../other', organizationId, undefined, request),
  ).rejects.toThrow();
  await expect(
    fetchScientificJob(jobId, 'invalid-organization', undefined, request),
  ).rejects.toThrow();
  await expect(
    fetchScientificJob(
      jobId,
      `${organizationId}\r\nX-Injected: 1`,
      undefined,
      request,
    ),
  ).rejects.toThrow();
  expect(request).not.toHaveBeenCalled();

  expect(() =>
    parseGatewayJob(jobId, {
      ...gatewayJob,
      job_id: '55555555-5555-4555-8555-555555555555',
    }),
  ).toThrow('otro trabajo');
  expect(() =>
    parseGatewayJob(jobId, { ...gatewayJob, status: 'unknown' }),
  ).toThrow();
  expect(() =>
    parseGatewayJob(jobId, { ...gatewayJob, job_type: 'other' }),
  ).toThrow();
});

it.each([
  {},
  null,
  [],
  { items: [] },
  { ...gatewayJob, config: [] },
  { ...gatewayJob, created_at: 'not-a-date' },
  { ...gatewayJob, created_at: '2026-10-06T12:29:00' },
  { id: jobId, status: 'running', updated_at: '2026-10-06T12:30:00Z' },
])('rejects empty or malformed Gateway responses', async (body) => {
  await expect(
    fetchScientificJob(jobId, organizationId, undefined, async () => body),
  ).rejects.toThrow();
});

it('rejects non-JSON Gateway payloads through createHttpClient', async () => {
  const client = createHttpClient(
    'https://api.example.test/api/v1',
    async () => 'token',
    async () =>
      ({
        ok: true,
        status: 200,
        json: async () => {
          throw new SyntaxError('Unexpected token');
        },
      }) as unknown as Response,
  );
  await expect(
    fetchScientificJob(jobId, organizationId, undefined, client),
  ).rejects.toMatchObject({
    status: 200,
    message: 'La API devolvió una respuesta JSON inválida.',
  });
});

it.each([401, 403, 404, 422, 503])(
  'preserves an HTTP %s rejection without leaking server details',
  async (status) => {
    await expect(
      fetchScientificJob(jobId, organizationId, undefined, async () => {
        throw new ApiError(status, 'rechazo');
      }),
    ).rejects.toMatchObject({ status });

    const client = createHttpClient(
      'https://api.example.test/api/v1',
      async () => 'token',
      async () =>
        ({
          ok: false,
          status,
          json: async () => ({
            error: 'HTTP Error',
            message: 'SECRET_ORG_CHECK_TRACE',
            correlation_id: 'corr-job',
          }),
        }) as unknown as Response,
    );
    await expect(
      fetchScientificJob(jobId, organizationId, undefined, client),
    ).rejects.toMatchObject({ status });
  },
);
