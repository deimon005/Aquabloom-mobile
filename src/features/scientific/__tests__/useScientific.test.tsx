import * as React from 'react';
import { ApiError, NetworkError } from '../../../infrastructure/http/http';
import { catalogCache } from '../../offline/data/catalogCache';
import { Text } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { onlineManager, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCurrentUser } from '../../auth/application/useCurrentUser';
import {
  SCIENTIFIC_JOB_MAX_POLL_UPDATES,
  SCIENTIFIC_JOB_POLL_INTERVAL_MS,
  useEstimates,
  useScientificJob,
} from '../application/useScientific';
import {
  loadEstimates,
  loadJob,
  type ScientificSource,
} from '../application/scientificSource';

const mockCancelQueries = jest.fn(async () => undefined);
const mockGetQueryState = jest.fn();
const mockRefetchQueries = jest.fn(async () => undefined);

jest.mock('@tanstack/react-query', () => ({
  useQuery: jest.fn(() => ({})),
  useQueryClient: jest.fn(() => ({
    cancelQueries: mockCancelQueries,
    getQueryState: mockGetQueryState,
    refetchQueries: mockRefetchQueries,
  })),
  onlineManager: { isOnline: jest.fn() },
}));
jest.mock('../../offline/data/catalogCache', () => ({
  catalogCache: {
    version: () => 0,
    now: () => 100,
    read: jest.fn(),
    write: jest.fn(async () => undefined),
    remove: jest.fn(async () => undefined),
  },
}));
jest.mock('../../auth/application/useCurrentUser', () => ({
  useCurrentUser: jest.fn(),
}));
jest.mock('../application/scientificSource', () => {
  const actual = jest.requireActual<
    typeof import('../application/scientificSource')
  >('../application/scientificSource');
  return {
    ...actual,
    loadEstimates: jest.fn(),
    loadJob: jest.fn(),
    scientificJobOrganizationId: '33333333-3333-4333-8333-333333333333',
  };
});
jest.mock('../../../config/env', () => ({
  env: { apiUrl: 'https://api.example.test' },
}));

const query = useQuery as jest.Mock;
const session = useCurrentUser as jest.Mock;
const id = '11111111-1111-4111-8111-111111111111';
const organizationId = '33333333-3333-4333-8333-333333333333';
const emptyResponse = {
  items: [],
  model_status: 'experimental' as const,
  scope: 'historical_dataset_points' as const,
};

function Probe({
  source,
  value = id,
  includeSatellite = false,
  orgId,
  focused,
}: {
  source: ScientificSource;
  value?: string;
  includeSatellite?: boolean;
  orgId?: string;
  focused?: boolean;
}) {
  useEstimates(value, source, { includeSatellite });
  useScientificJob(
    value,
    source,
    orgId,
    focused === undefined ? undefined : { focused },
  );
  return <Text>Query probe</Text>;
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(useQueryClient).mockReturnValue({
    cancelQueries: mockCancelQueries,
    getQueryState: mockGetQueryState,
    refetchQueries: mockRefetchQueries,
  } as unknown as ReturnType<typeof useQueryClient>);
  jest.mocked(catalogCache.read).mockReset();
  jest.mocked(onlineManager.isOnline).mockReturnValue(true);
  jest.mocked(loadEstimates).mockResolvedValue(emptyResponse);
  jest.mocked(catalogCache.write).mockResolvedValue(undefined);
  jest.mocked(catalogCache.remove).mockResolvedValue(undefined);
  session.mockReturnValue({ user: { id: 'franco' } });
});

it.each(['demo', 'live'] as const)(
  'keys %s estimates and jobs by API, user, source, identity and organization/satellite scope',
  async (source) => {
    await render(<Probe source={source} />);
    const options = query.mock.calls.map(([value]) => value);
    expect(options[0].queryKey).toEqual([
      'scientific',
      'https://api.example.test',
      'franco',
      source,
      'estimates',
      id,
      false,
    ]);
    expect(options[1].queryKey).toEqual([
      'scientific',
      'https://api.example.test',
      'franco',
      source,
      'job',
      id,
      source === 'live' ? organizationId : undefined,
    ]);
    expect(options[0].enabled).toBe(true);
    expect(options[1].enabled).toBe(true);
    expect(options[1].gcTime).toBe(source === 'live' ? 0 : undefined);
    expect(options[1].networkMode).toBe(
      source === 'live' ? 'online' : 'always',
    );
    const controller = new AbortController();
    await options[0].queryFn({ signal: controller.signal });
    expect(loadEstimates).toHaveBeenCalledWith(source, id, controller.signal, {
      includeSatellite: false,
    });
    await options[1].queryFn({ signal: controller.signal });
    expect(loadJob).toHaveBeenCalledWith(
      source,
      id,
      controller.signal,
      source === 'live' ? organizationId : undefined,
    );
  },
);

it('isolates job queries across organizations and disables invalid or missing organizationId', async () => {
  const otherOrg = '44444444-4444-4444-8444-444444444444';
  const view = await render(<Probe source="live" orgId="invalid-org" />);
  expect(query.mock.calls[1][0].enabled).toBe(false);

  await view.rerender(
    <Probe source="live" orgId={` ${otherOrg.toUpperCase()} `} />,
  );
  const validOptions = query.mock.calls.at(-1)![0];
  expect(validOptions.enabled).toBe(true);
  expect(validOptions.queryKey[6]).toBe(otherOrg);
});

it('does not enable requests before a user session is available', async () => {
  session.mockReturnValue({ user: null });
  await render(<Probe source="live" />);
  expect(query.mock.calls.every(([options]) => options.enabled === false)).toBe(
    true,
  );
});

it.each([
  { source: 'disabled', value: id },
  { source: 'live', value: '../bad' },
] as const)('disables reads for $source / $value', async (props) => {
  await render(<Probe {...props} />);
  expect(query.mock.calls.every(([options]) => options.enabled === false)).toBe(
    true,
  );
});

it('changes the query scope when the account changes, rather than sharing private data', async () => {
  const view = await render(<Probe source="live" />);
  session.mockReturnValue({ user: { id: 'other' } });
  await view.rerender(<Probe source="live" />);
  expect(
    query.mock.calls
      .slice(-2)
      .every(([options]) => options.queryKey[2] === 'other'),
  ).toBe(true);
});

it('uses a dated, account-, lake-, and satellite-scoped snapshot offline and refreshes on reconnect', async () => {
  const view = await render(<Probe source="live" />);
  const options = query.mock.calls[0][0];
  const signal = new AbortController().signal;
  const scope = JSON.stringify([
    'https://api.example.test',
    'scientific-estimates-v2',
    'franco',
    'historical',
  ]);
  await expect(options.queryFn({ signal })).resolves.toMatchObject({
    source: 'network',
  });
  expect(catalogCache.write).toHaveBeenCalledWith(
    scope,
    id,
    emptyResponse,
    0,
    signal,
  );

  jest
    .mocked(catalogCache.read)
    .mockImplementation(async (owner, lake) =>
      owner === scope && lake === id
        ? { data: emptyResponse, savedAt: 100 }
        : null,
    );
  jest.mocked(onlineManager.isOnline).mockReturnValue(false);
  await expect(options.queryFn({ signal })).resolves.toEqual({
    data: emptyResponse,
    savedAt: 100,
    source: 'cache',
  });
  expect(loadEstimates).toHaveBeenCalledTimes(1);

  await view.rerender(<Probe source="live" includeSatellite />);
  const satelliteOptions = query.mock.calls.at(-2)![0];
  expect(satelliteOptions.queryKey[6]).toBe(true);
  await expect(satelliteOptions.queryFn({ signal })).rejects.toThrow(
    'No hay datos guardados',
  );

  session.mockReturnValue({ user: { id: 'other' } });
  await view.rerender(<Probe source="live" />);
  await expect(query.mock.calls.at(-2)![0].queryFn({ signal })).rejects.toThrow(
    'No hay datos guardados',
  );

  expect(options.refetchOnReconnect).toBe('always');
  jest.mocked(onlineManager.isOnline).mockReturnValue(true);
  await expect(options.queryFn({ signal })).resolves.toMatchObject({
    source: 'network',
  });
});

it.each([401, 403, 404, 422, 503])(
  'does not expose stored results after HTTP %s',
  async (status) => {
    await render(<Probe source="live" />);
    const error = new ApiError(status, 'restricted detail');
    jest.mocked(loadEstimates).mockRejectedValue(error);
    await expect(query.mock.calls[0][0].queryFn({})).rejects.toBe(error);
    expect(catalogCache.read).not.toHaveBeenCalled();
    expect(catalogCache.remove).toHaveBeenCalledTimes(
      status === 401 || status === 403 || status === 404 ? 1 : 0,
    );
  },
);

it('uses the authorized snapshot if connectivity drops during a request', async () => {
  await render(<Probe source="live" />);
  jest.mocked(loadEstimates).mockRejectedValue(new NetworkError());
  jest
    .mocked(catalogCache.read)
    .mockResolvedValue({ data: emptyResponse, savedAt: 100 });
  await expect(query.mock.calls[0][0].queryFn({})).resolves.toMatchObject({
    source: 'cache',
  });
});

it('polls active live jobs every 5s and stops for terminal statuses, errors, the update limit, or demo mode', async () => {
  await render(<Probe source="live" />);
  const liveInterval = query.mock.calls[1][0].refetchInterval;
  for (const status of ['pending', 'queued', 'running'] as const) {
    expect(
      liveInterval({
        state: { status: 'success', data: { status }, dataUpdateCount: 1 },
      }),
    ).toBe(SCIENTIFIC_JOB_POLL_INTERVAL_MS);
  }
  expect(
    liveInterval({
      state: {
        status: 'success',
        data: { status: 'running' },
        dataUpdateCount: SCIENTIFIC_JOB_MAX_POLL_UPDATES - 1,
      },
    }),
  ).toBe(SCIENTIFIC_JOB_POLL_INTERVAL_MS);
  expect(
    liveInterval({
      state: {
        status: 'success',
        data: { status: 'running' },
        dataUpdateCount: SCIENTIFIC_JOB_MAX_POLL_UPDATES,
      },
    }),
  ).toBe(false);
  for (const status of ['completed', 'failed', 'cancelled'] as const) {
    expect(
      liveInterval({
        state: { status: 'success', data: { status }, dataUpdateCount: 1 },
      }),
    ).toBe(false);
  }
  expect(
    liveInterval({
      state: {
        status: 'error',
        data: { status: 'running' },
        dataUpdateCount: 1,
      },
    }),
  ).toBe(false);

  await render(<Probe source="demo" />);
  const demoInterval = query.mock.calls[3][0].refetchInterval;
  expect(
    demoInterval({
      state: {
        status: 'success',
        data: { status: 'running' },
        dataUpdateCount: 1,
      },
    }),
  ).toBe(false);
});

it('recovers live jobs on reconnect after NetworkError and refreshes active jobs without retrying rejections or terminal jobs', async () => {
  await render(<Probe source="live" />);
  const liveReconnect = query.mock.calls[1][0].refetchOnReconnect;
  expect(
    liveReconnect({ state: { status: 'error', error: new NetworkError() } }),
  ).toBe(true);
  for (const status of [401, 403, 404, 422, 503]) {
    expect(
      liveReconnect({
        state: { status: 'error', error: new ApiError(status, 'detail') },
      }),
    ).toBe(false);
  }
  expect(
    liveReconnect({
      state: { status: 'error', error: new Error('ZodError: invalid') },
    }),
  ).toBe(false);
  for (const status of ['pending', 'queued', 'running'] as const) {
    expect(
      liveReconnect({ state: { status: 'success', data: { status } } }),
    ).toBe('always');
  }
  for (const status of ['completed', 'failed', 'cancelled'] as const) {
    expect(
      liveReconnect({ state: { status: 'success', data: { status } } }),
    ).toBe(false);
  }

  await render(<Probe source="demo" />);
  const demoReconnect = query.mock.calls[3][0].refetchOnReconnect;
  expect(
    demoReconnect({ state: { status: 'error', error: new NetworkError() } }),
  ).toBe(false);
});

it('gates live job polling, reconnect, window focus, and initial mount fetch on navigation focus', async () => {
  const view = await render(<Probe source="live" focused={false} />);
  const unfocusedOptions = query.mock.calls[1][0];
  expect(
    unfocusedOptions.enabled({ state: { status: 'pending', data: undefined } }),
  ).toBe(false);
  expect(
    unfocusedOptions.enabled({ state: { status: 'error', data: undefined } }),
  ).toBe(true);
  expect(
    unfocusedOptions.enabled({
      state: { status: 'success', data: { status: 'running' } },
    }),
  ).toBe(true);
  expect(
    unfocusedOptions.refetchInterval({
      state: {
        status: 'success',
        data: { status: 'running' },
        dataUpdateCount: 1,
      },
    }),
  ).toBe(false);
  expect(
    unfocusedOptions.refetchOnReconnect({
      state: { status: 'error', error: new NetworkError() },
    }),
  ).toBe(false);
  expect(
    unfocusedOptions.refetchOnWindowFocus({
      state: {
        status: 'success',
        data: { status: 'running' },
        dataUpdateCount: 1,
      },
    }),
  ).toBe(false);

  await view.rerender(<Probe source="live" focused />);
  const focusedOptions = query.mock.calls.at(-1)![0];
  expect(focusedOptions.enabled).toBe(true);
  expect(
    focusedOptions.refetchInterval({
      state: {
        status: 'success',
        data: { status: 'running' },
        dataUpdateCount: 1,
      },
    }),
  ).toBe(SCIENTIFIC_JOB_POLL_INTERVAL_MS);
  expect(
    focusedOptions.refetchOnWindowFocus({
      state: {
        status: 'success',
        data: { status: 'running' },
        dataUpdateCount: 1,
      },
    }),
  ).toBe('always');
  expect(
    focusedOptions.refetchOnWindowFocus({
      state: {
        status: 'success',
        data: { status: 'completed' },
        dataUpdateCount: 1,
      },
    }),
  ).toBe(false);
  expect(
    focusedOptions.refetchOnWindowFocus({
      state: {
        status: 'error',
        data: { status: 'running' },
        dataUpdateCount: 1,
      },
    }),
  ).toBe(false);

  mockGetQueryState.mockReturnValue({
    status: 'success',
    data: { status: 'running' },
    dataUpdateCount: 1,
  });
  await view.rerender(<Probe source="live" focused={false} />);
  expect(mockCancelQueries).toHaveBeenCalledWith({
    queryKey: focusedOptions.queryKey,
    exact: true,
  });
});

it.each([
  { qaEnabled: true, flag: undefined },
  { qaEnabled: false, flag: 'false' },
] as const)(
  'disables live estimates and job queries when androidQa=$qaEnabled or flag=$flag even if live source and organizationId are passed directly',
  async ({ qaEnabled, flag }) => {
    const prevFlag = process.env.EXPO_PUBLIC_SCIENTIFIC_API_ENABLED;
    try {
      if (flag === undefined)
        delete process.env.EXPO_PUBLIC_SCIENTIFIC_API_ENABLED;
      else process.env.EXPO_PUBLIC_SCIENTIFIC_API_ENABLED = flag;

      jest.doMock('react', () => React);
      jest.doMock('../../../config/androidQa', () => ({
        androidQa: qaEnabled,
      }));
      jest.dontMock('../application/scientificSource');
      jest.doMock('../../../providers/ConnectivityProvider', () => ({
        useConnectivity: () => 'online',
      }));

      let IsolatedProbe!: typeof Probe;
      jest.isolateModules(() => {
        const mod = jest.requireActual<
          typeof import('../application/useScientific')
        >('../application/useScientific');
        IsolatedProbe = function Isolated({
          source,
          value = id,
          includeSatellite = false,
          orgId,
        }: {
          source: ScientificSource;
          value?: string;
          includeSatellite?: boolean;
          orgId?: string;
        }) {
          mod.useEstimates(value, source, { includeSatellite });
          mod.useScientificJob(value, source, orgId);
          return <Text>Query probe</Text>;
        };
      });

      query.mockClear();
      await render(<IsolatedProbe source="live" orgId={organizationId} />);
      expect(query.mock.calls[0][0].enabled).toBe(false);
      expect(query.mock.calls[1][0].enabled).toBe(false);
      expect(query.mock.calls[1][0].queryKey[6]).toBeUndefined();

      await render(<IsolatedProbe source="demo" orgId={organizationId} />);
      expect(query.mock.calls[2][0].enabled).toBe(true);
      expect(query.mock.calls[3][0].enabled).toBe(true);
    } finally {
      jest.dontMock('react');
      jest.dontMock('../../../config/androidQa');
      jest.dontMock('../../../providers/ConnectivityProvider');
      jest.doMock('../application/scientificSource', () => {
        const actual = jest.requireActual<
          typeof import('../application/scientificSource')
        >('../application/scientificSource');
        return {
          ...actual,
          loadEstimates,
          loadJob,
          scientificJobOrganizationId: organizationId,
        };
      });
      if (prevFlag === undefined)
        delete process.env.EXPO_PUBLIC_SCIENTIFIC_API_ENABLED;
      else process.env.EXPO_PUBLIC_SCIENTIFIC_API_ENABLED = prevFlag;
    }
  },
);
it('hides stale data and savedAt from useEstimates when a refetch fails with an error', async () => {
  function Capture() {
    const result = useEstimates(id, 'live');
    return (
      <Text>
        {`data:${result.data ? 'present' : 'none'} savedAt:${result.savedAt ?? 'none'}`}
      </Text>
    );
  }
  query.mockReturnValueOnce({
    data: { data: emptyResponse, source: 'cache', savedAt: 100 },
    isError: true,
    error: new ApiError(403, 'restricted'),
  });
  await render(<Capture />);
  expect(screen.getByText('data:none savedAt:none')).toBeTruthy();
});
