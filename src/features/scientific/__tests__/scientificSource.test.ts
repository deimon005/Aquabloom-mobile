import { fetchLakeEstimates } from '../data/estimatesApi';
import { fetchScientificJob } from '../data/jobsApi';
import { scientificJobStatuses } from '../domain/job';
import {
  demoJobIds,
  loadEstimates,
  loadJob,
  scientificJobSource,
  scientificSource,
} from '../application/scientificSource';
import { ApiError } from '../../../infrastructure/http/http';
import {
  canRetryScientific,
  formatEstimateCoordinates,
  hasEstimateCoordinates,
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
const organizationId = '33333333-3333-4333-8333-333333333333';

function resolveSourcesWithEnv({
  flag,
  orgId,
  propOrgId,
  qaEnabled,
  demo,
}: {
  flag?: string;
  orgId?: string;
  propOrgId?: string;
  qaEnabled: boolean;
  demo?: unknown;
}) {
  const prevFlag = process.env.EXPO_PUBLIC_SCIENTIFIC_API_ENABLED;
  const prevOrg = process.env.EXPO_PUBLIC_SCIENTIFIC_JOB_ORGANIZATION_ID;
  try {
    if (flag === undefined)
      delete process.env.EXPO_PUBLIC_SCIENTIFIC_API_ENABLED;
    else process.env.EXPO_PUBLIC_SCIENTIFIC_API_ENABLED = flag;
    if (orgId === undefined)
      delete process.env.EXPO_PUBLIC_SCIENTIFIC_JOB_ORGANIZATION_ID;
    else process.env.EXPO_PUBLIC_SCIENTIFIC_JOB_ORGANIZATION_ID = orgId;

    jest.doMock('../../../config/androidQa', () => ({
      androidQa: qaEnabled,
    }));

    let estimatesSource: ReturnType<typeof scientificSource> = 'disabled';
    let jobSource: ReturnType<typeof scientificJobSource> = 'disabled';
    jest.isolateModules(() => {
      const mod = jest.requireActual<
        typeof import('../application/scientificSource')
      >('../application/scientificSource');
      estimatesSource = mod.scientificSource(demo);
      jobSource = mod.scientificJobSource(demo, propOrgId);
    });
    return { estimatesSource, jobSource };
  } finally {
    jest.dontMock('../../../config/androidQa');
    if (prevFlag === undefined)
      delete process.env.EXPO_PUBLIC_SCIENTIFIC_API_ENABLED;
    else process.env.EXPO_PUBLIC_SCIENTIFIC_API_ENABLED = prevFlag;
    if (prevOrg === undefined)
      delete process.env.EXPO_PUBLIC_SCIENTIFIC_JOB_ORGANIZATION_ID;
    else process.env.EXPO_PUBLIC_SCIENTIFIC_JOB_ORGANIZATION_ID = prevOrg;
  }
}

beforeEach(() => jest.clearAllMocks());

it('enables live estimates by default, gates live jobs on valid organization UUID, and keeps Android QA / disabled flag respected', () => {
  expect(scientificSource(undefined)).toBe('live');
  expect(scientificSource(['1'])).toBe('live');
  expect(scientificSource('1')).toBe('demo');
  expect(scientificJobSource('1')).toBe('demo');
  expect(scientificJobSource(undefined, organizationId)).toBe('live');

  expect(resolveSourcesWithEnv({ qaEnabled: false })).toEqual({
    estimatesSource: 'live',
    jobSource: 'disabled',
  });
  expect(
    resolveSourcesWithEnv({
      flag: 'true',
      orgId: organizationId,
      qaEnabled: false,
    }),
  ).toEqual({
    estimatesSource: 'live',
    jobSource: 'live',
  });
  expect(
    resolveSourcesWithEnv({
      orgId: 'not-a-uuid',
      qaEnabled: false,
    }),
  ).toEqual({
    estimatesSource: 'live',
    jobSource: 'disabled',
  });
  // Explicit organizationId prop cannot bypass EXPO_PUBLIC_SCIENTIFIC_API_ENABLED=false or androidQa.
  expect(
    resolveSourcesWithEnv({
      flag: 'false',
      orgId: organizationId,
      propOrgId: organizationId,
      qaEnabled: false,
    }),
  ).toEqual({
    estimatesSource: 'disabled',
    jobSource: 'disabled',
  });
  expect(
    resolveSourcesWithEnv({
      flag: 'true',
      orgId: organizationId,
      propOrgId: organizationId,
      qaEnabled: true,
    }),
  ).toEqual({
    estimatesSource: 'disabled',
    jobSource: 'disabled',
  });
  expect(
    resolveSourcesWithEnv({
      flag: 'false',
      qaEnabled: true,
      demo: '1',
    }),
  ).toEqual({
    estimatesSource: 'demo',
    jobSource: 'demo',
  });
});

it('keeps disabled and unconfigured live job routes quiet and never silently substitutes demo data', async () => {
  await expect(loadEstimates('disabled', lakeId)).rejects.toThrow(
    'deshabilitada',
  );
  await expect(loadJob('disabled', demoJobIds[0])).rejects.toThrow(
    'deshabilitada',
  );
  await expect(
    loadJob('live', demoJobIds[0], undefined, undefined),
  ).rejects.toThrow('contexto de organización');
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

it('calls live estimates and job adapters explicitly with AbortSignal, include_satellite opt-in, and organizationId', async () => {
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

  await loadJob('live', demoJobIds[0], controller.signal, organizationId);
  expect(fetchScientificJob).toHaveBeenCalledWith(
    demoJobIds[0],
    organizationId,
    controller.signal,
  );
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
    loadJob('live', demoJobIds[0], controller.signal, organizationId),
  ).rejects.toThrow('cancelada');
  expect(fetchLakeEstimates).not.toHaveBeenCalled();
  expect(fetchScientificJob).not.toHaveBeenCalled();
});

it.each([401, 403, 404, 422, 500, 503])(
  'hides raw server traces for status %s and classifies retryability',
  (status) => {
    const error = new ApiError(status, 'SQL password=secret');
    expect(scientificError(error)).not.toContain('secret');
    expect(scientificError(new Error('private stack'))).not.toContain(
      'private',
    );
    expect(canRetryScientific(error)).toBe(
      ![401, 403, 404, 422].includes(status),
    );
  },
);

it('labels null, whitespace and missing metadata without guessing versions', () => {
  expect(metadata(null)).toBe('No informado');
  expect(metadata('   ')).toBe('No informado');
  expect(metadata(undefined)).toBe('No informado');
  expect(metadata(' v2 ')).toBe('v2');
});

it('validates and formats estimate coordinates consistently with GeoJSON markers including 0,0 and rejecting out-of-range values', () => {
  const base = {
    id: '22222222-2222-4222-8222-222222222222',
    lake_id: lakeId,
    point_id: 'P-01',
    value: 11.8,
    unit: 'ug/L',
    variable: 'chl_a',
    observed_at: '2026-11-15T14:00:00Z',
    status: 'experimental',
    warnings: [],
  };

  expect(
    hasEstimateCoordinates({ ...base, latitude: -38.695, longitude: -72.59 }),
  ).toBe(true);
  expect(
    formatEstimateCoordinates({
      ...base,
      latitude: -38.695,
      longitude: -72.59,
    }),
  ).toBe('-38.695, -72.59');

  expect(hasEstimateCoordinates({ ...base, latitude: 0, longitude: 0 })).toBe(
    true,
  );
  expect(
    formatEstimateCoordinates({ ...base, latitude: 0, longitude: 0 }),
  ).toBe('0, 0');

  for (const invalid of [
    { latitude: null, longitude: -72.59 },
    { latitude: -38.695, longitude: undefined },
    { latitude: Number.NaN, longitude: -72.59 },
    { latitude: -38.695, longitude: Number.POSITIVE_INFINITY },
    { latitude: 91, longitude: -72.59 },
    { latitude: -38.695, longitude: -181 },
  ]) {
    expect(hasEstimateCoordinates({ ...base, ...invalid })).toBe(false);
    expect(formatEstimateCoordinates({ ...base, ...invalid })).toBe(
      'No informadas',
    );
  }
});
