import { fetchLakeEstimates } from '../data/estimatesApi';
import { fetchScientificJob } from '../data/jobsApi';
import { scientificJobStatuses } from '../domain/job';
import {
  demoJobIds,
  loadEstimates,
  loadJob,
  scientificSource,
} from '../application/scientificSource';
import { ApiError } from '../../../infrastructure/http/http';
import {
  metadata,
  scientificError,
} from '../presentation/scientificPresentation';

jest.mock('../data/estimatesApi', () => ({
  ...jest.requireActual('../data/estimatesApi'),
  fetchLakeEstimates: jest.fn(),
}));
jest.mock('../data/jobsApi', () => ({
  ...jest.requireActual('../data/jobsApi'),
  fetchScientificJob: jest.fn(),
}));

const lakeId = '11111111-1111-4111-8111-111111111111';

function resolveSourceWithEnv(
  flag: string | undefined,
  qaEnabled: boolean,
  demo?: unknown,
) {
  const previous = process.env.EXPO_PUBLIC_SCIENTIFIC_API_ENABLED;
  try {
    if (flag === undefined)
      delete process.env.EXPO_PUBLIC_SCIENTIFIC_API_ENABLED;
    else process.env.EXPO_PUBLIC_SCIENTIFIC_API_ENABLED = flag;

    jest.doMock('../../../config/androidQa', () => ({
      androidQa: qaEnabled,
    }));

    let result: ReturnType<typeof scientificSource> = 'disabled';
    jest.isolateModules(() => {
      const mod = jest.requireActual<
        typeof import('../application/scientificSource')
      >('../application/scientificSource');
      result = mod.scientificSource(demo);
    });
    return result;
  } finally {
    jest.dontMock('../../../config/androidQa');
    if (previous === undefined)
      delete process.env.EXPO_PUBLIC_SCIENTIFIC_API_ENABLED;
    else process.env.EXPO_PUBLIC_SCIENTIFIC_API_ENABLED = previous;
  }
}

beforeEach(() => jest.clearAllMocks());

it('enables live estimates by default, allows explicit false opt-out, and keeps Android QA disabled', () => {
  expect(scientificSource(undefined)).toBe('live');
  expect(scientificSource(['1'])).toBe('live');
  expect(scientificSource('1')).toBe('demo');
  expect(resolveSourceWithEnv(undefined, false)).toBe('live');
  expect(resolveSourceWithEnv('true', false)).toBe('live');
  expect(resolveSourceWithEnv('false', false)).toBe('disabled');
  expect(resolveSourceWithEnv(undefined, true)).toBe('disabled');
  expect(resolveSourceWithEnv('true', true)).toBe('disabled');
  expect(resolveSourceWithEnv('false', true, '1')).toBe('demo');
});

it('keeps disabled and live job routes quiet and never silently substitutes demo data', async () => {
  await expect(loadEstimates('disabled', lakeId)).rejects.toThrow(
    'deshabilitada',
  );
  await expect(loadJob('disabled', demoJobIds[0])).rejects.toThrow(
    'deshabilitada',
  );
  await expect(loadJob('live', demoJobIds[0])).rejects.toThrow('no incluye');
  expect(fetchLakeEstimates).not.toHaveBeenCalled();
  expect(fetchScientificJob).not.toHaveBeenCalled();
});

it('scopes synthetic estimates to the selected lake without network or invented metadata', async () => {
  const response = await loadEstimates('demo', lakeId);
  expect(response.model_status).toBe('experimental');
  expect(response.scope).toBe('historical_dataset_points');
  expect(response.items).toHaveLength(1);
  expect(response.items[0]).toMatchObject({
    lake_id: lakeId,
    point_id: 'P-DEMO-01',
    dataset_id: null,
  });
  expect(fetchLakeEstimates).not.toHaveBeenCalled();
});

it.each(scientificJobStatuses)(
  'provides a clearly synthetic %s job without writing or networking',
  async (status) => {
    const job = await loadJob(
      'demo',
      demoJobIds[scientificJobStatuses.indexOf(status)],
    );
    expect(job.status).toBe(status);
    expect(job.progress).toBe(status === 'running' ? 30 : undefined);
    expect(fetchScientificJob).not.toHaveBeenCalled();
  },
);

it('calls live estimates adapter explicitly with AbortSignal and include_satellite opt-in without calling live jobs', async () => {
  const controller = new AbortController();
  await loadEstimates('live', lakeId, controller.signal);
  expect(fetchLakeEstimates).toHaveBeenCalledWith(lakeId, controller.signal);

  await loadEstimates('live', lakeId, controller.signal, {
    includeSatellite: true,
  });
  expect(fetchLakeEstimates).toHaveBeenLastCalledWith(
    lakeId,
    controller.signal,
    undefined,
    { includeSatellite: true },
  );
  expect(fetchScientificJob).not.toHaveBeenCalled();
});

it('rejects malformed ids, unknown demo jobs and cancelled reads', async () => {
  await expect(loadEstimates('demo', '../invalid')).rejects.toThrow();
  await expect(loadJob('demo', lakeId)).rejects.toThrow('inexistente');
  const controller = new AbortController();
  controller.abort();
  await expect(
    loadEstimates('live', lakeId, controller.signal),
  ).rejects.toThrow('cancelada');
  await expect(
    loadJob('live', demoJobIds[0], controller.signal),
  ).rejects.toThrow('cancelada');
  expect(fetchLakeEstimates).not.toHaveBeenCalled();
  expect(fetchScientificJob).not.toHaveBeenCalled();
});

it.each([401, 403, 404, 500])(
  'hides raw server traces for status %s',
  (status) => {
    expect(
      scientificError(new ApiError(status, 'SQL password=secret')),
    ).not.toContain('secret');
    expect(scientificError(new Error('private stack'))).not.toContain(
      'private',
    );
  },
);

it('labels null, whitespace and missing metadata without guessing versions', () => {
  expect(metadata(null)).toBe('No informado');
  expect(metadata('   ')).toBe('No informado');
  expect(metadata(undefined)).toBe('No informado');
  expect(metadata(' v2 ')).toBe('v2');
});
