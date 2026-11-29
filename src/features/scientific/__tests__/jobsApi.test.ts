import { fetchScientificJob } from '../data/jobsApi';
import { parseGatewayJob, parseScientificJob } from '../data/dto/jobDto';
import { scientificJobStatuses } from '../domain/job';
import { ApiError } from '../../../infrastructure/http/http';

const jobId = '44444444-4444-4444-8444-444444444444';
const organizationId = '11111111-1111-4111-8111-111111111111';
const gatewayJob = {
  job_id: jobId,
  job_type: 'estimation',
  status: 'running',
  config: {},
  created_at: '2026-10-06T12:29:00+00:00',
  updated_at: null,
};

it.each(scientificJobStatuses)('reconoce el estado %s', (status) => {
  expect(
    parseScientificJob(jobId, {
      id: jobId,
      status,
      updated_at: '2026-10-06T12:30:00Z',
    }).status,
  ).toBe(status);
});

it('consulta un trabajo existente sin iniciar entrenamiento', async () => {
  const request = jest.fn(async () => gatewayJob);
  const controller = new AbortController();

  await expect(
    fetchScientificJob(jobId, organizationId, controller.signal, request),
  ).resolves.toEqual({ id: jobId, status: 'running', updated_at: null });
  expect(request).toHaveBeenCalledTimes(1);
  expect(request).toHaveBeenCalledWith(`/executions/${jobId}`, {
    headers: { 'X-Organization-ID': organizationId },
    signal: controller.signal,
  });
});

it('rechaza identificadores o respuestas que no correspondan al trabajo', async () => {
  const request = jest.fn();
  await expect(
    fetchScientificJob('../other', organizationId, undefined, request),
  ).rejects.toThrow();
  await expect(
    fetchScientificJob(jobId, 'invalid-organization', undefined, request),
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
});

it.each([{}, { items: [] }, { ...gatewayJob, config: [] }])(
  'rejects empty or malformed Gateway responses',
  async (body) => {
    await expect(
      fetchScientificJob(jobId, organizationId, undefined, async () => body),
    ).rejects.toThrow();
  },
);

it.each([401, 403, 404])('preserves an HTTP %s rejection', async (status) => {
  await expect(
    fetchScientificJob(jobId, organizationId, undefined, async () => {
      throw new ApiError(status, 'rechazo');
    }),
  ).rejects.toMatchObject({ status });
});
