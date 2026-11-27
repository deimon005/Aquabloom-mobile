import { createAquaBloomAuthClient } from '../aquabloomAuthClient';

const baseUrl = 'https://api.example.test/api/v1';
const credentials = {
  email: 'person@example.test',
  password: 'synthetic-test-password',
};
const session = (overrides = {}) => ({
  access_token: 'synthetic-access-token-'.repeat(4),
  refresh_token: 'synthetic_refresh_token_'.repeat(3),
  token_type: 'bearer',
  expires_in: 1200,
  mfa_required: false,
  user: {
    id: '10000000-0000-4000-8000-000000000001',
    email: credentials.email,
    app_metadata: { role: 'auditor', auth_provider: 'aquabloom' },
  },
  ...overrides,
});
const response = (data: unknown, status = 200) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => data,
});
function setup() {
  const records = new Map<string, string>();
  const storage = {
    getItem: jest.fn(async (key: string) => records.get(key) ?? null),
    setItem: jest.fn(async (key: string, value: string) => {
      records.set(key, value);
    }),
    removeItem: jest.fn(async (key: string) => {
      records.delete(key);
    }),
  };
  const fetcher = jest.fn();
  let time = 1000000;
  const options = { baseUrl, storage, fetcher, now: () => time };
  return {
    records,
    storage,
    fetcher,
    options,
    advance: (ms: number) => {
      time += ms;
    },
    client: createAquaBloomAuthClient(options),
  };
}

it('uses the root auth endpoint, sends MFA only when supplied and stores only a refresh token', async () => {
  const { client, fetcher, records } = setup();
  fetcher.mockResolvedValue(response(session()));
  expect(
    await client.auth.signInWithPassword({
      ...credentials,
      secondFactor: '123456',
    }),
  ).toEqual({ error: null });
  expect(fetcher).toHaveBeenCalledWith(
    'https://api.example.test/auth/login',
    expect.objectContaining({
      method: 'POST',
      credentials: 'omit',
      redirect: 'error',
      cache: 'no-store',
      body: JSON.stringify({ ...credentials, second_factor: '123456' }),
    }),
  );
  const stored = JSON.parse([...records.values()][0]);
  expect(stored).toEqual({
    version: 1,
    baseUrl: 'https://api.example.test',
    refreshToken: session().refresh_token,
  });
  expect(stored).not.toHaveProperty('access_token');
  expect(stored).not.toHaveProperty('user');
  expect(
    (await client.auth.getSession()).data.session?.user.user_metadata,
  ).toEqual({});
});

it('restores by rotating the saved refresh token and serializes concurrent reads', async () => {
  const { client, fetcher, options, records } = setup();
  fetcher.mockResolvedValueOnce(response(session()));
  await client.auth.signInWithPassword(credentials);
  const rotated = session({ refresh_token: 'rotated_refresh_'.repeat(4) });
  fetcher.mockResolvedValueOnce(response(rotated));
  const restarted = createAquaBloomAuthClient(options);
  const results = await Promise.all([
    restarted.auth.getSession(),
    restarted.auth.getSession(),
  ]);
  expect(
    results.every((value) => value.data.session?.user.id === session().user.id),
  ).toBe(true);
  expect(fetcher).toHaveBeenCalledTimes(2);
  expect(fetcher.mock.calls[1][0]).toBe(
    'https://api.example.test/auth/refresh',
  );
  expect(JSON.parse([...records.values()][0]).refreshToken).toBe(
    rotated.refresh_token,
  );
});

it('does not send a saved token to another API origin', async () => {
  const { client, fetcher, options, records } = setup();
  fetcher.mockResolvedValueOnce(response(session()));
  await client.auth.signInWithPassword(credentials);
  const different = createAquaBloomAuthClient({
    ...options,
    baseUrl: 'https://other.example.test/api/v1',
  });
  expect((await different.auth.getSession()).data.session).toBeNull();
  expect(fetcher).toHaveBeenCalledTimes(1);
  expect(records.size).toBe(0);
});

it('clears revoked sessions instead of restoring a saved identity', async () => {
  const { client, fetcher, records, advance } = setup();
  fetcher.mockResolvedValueOnce(response(session()));
  await client.auth.signInWithPassword(credentials);
  advance(1200000);
  fetcher.mockResolvedValueOnce(
    response({ detail: 'private server detail' }, 401),
  );
  expect((await client.auth.getSession()).data.session).toBeNull();
  expect(records.size).toBe(0);
});

it('retains the refresh token after a temporary network failure and never returns an expired access token', async () => {
  const { client, fetcher, records, advance } = setup();
  fetcher.mockResolvedValueOnce(response(session()));
  await client.auth.signInWithPassword(credentials);
  advance(1200000);
  fetcher.mockRejectedValueOnce(new Error('private connection detail'));
  expect(await client.auth.getSession()).toMatchObject({
    data: { session: null },
    error: { code: 'connection_failed' },
  });
  expect(records.size).toBe(1);
  fetcher.mockResolvedValueOnce(response(session()));
  expect((await client.auth.getSession()).data.session).not.toBeNull();
});

it('revokes a newly created session if secure persistence fails', async () => {
  const { client, fetcher, storage } = setup();
  storage.setItem.mockRejectedValueOnce(new Error('private keychain detail'));
  fetcher
    .mockResolvedValueOnce(response(session()))
    .mockResolvedValueOnce(response(null, 204));
  expect(await client.auth.signInWithPassword(credentials)).toMatchObject({
    error: { code: 'storage_failed' },
  });
  expect(fetcher.mock.calls[1][0]).toBe('https://api.example.test/auth/logout');
  expect((await client.auth.getSession()).data.session).toBeNull();
});

it.each([
  ['Se requiere el segundo factor.', 'mfa_required'],
  ['Segundo factor inválido o ya utilizado.', 'mfa_invalid'],
  ['a private error containing a credential', 'invalid_credentials'],
])(
  'translates a known login response without exposing its body: %s',
  async (detail, code) => {
    const { client, fetcher } = setup();
    fetcher.mockResolvedValueOnce(response({ detail }, 401));
    const result = await client.auth.signInWithPassword(credentials);
    expect(result.error).toMatchObject({ status: 401, code });
    expect(String(result.error)).not.toContain(detail);
  },
);

it('rejects malformed session responses without leaking validation input', async () => {
  const { client, fetcher, records } = setup();
  fetcher.mockResolvedValue(response(session({ mfa_required: undefined })));
  const result = await client.auth.signInWithPassword(credentials);
  expect(result.error).toMatchObject({ code: 'invalid_response' });
  expect(String(result.error)).not.toContain(session().access_token);
  expect(records.size).toBe(0);
});

it('keeps enrollment sessions ephemeral and recovery codes visible until explicitly acknowledged', async () => {
  const { client, fetcher, records } = setup();
  const events: (boolean | undefined)[] = [];
  client.auth.onAuthStateChange((_event, value) =>
    events.push(value?.mfa_required),
  );
  fetcher.mockResolvedValueOnce(response(session({ mfa_required: true })));
  await client.auth.signInWithPassword(credentials);
  expect(records.size).toBe(0);
  fetcher.mockResolvedValueOnce(
    response({
      provisioning_uri:
        'otpauth://totp/AquaBloom?issuer=AquaBloom&secret=ABCDEFGHIJKLMNOP',
      enabled: false,
    }),
  );
  expect(await client.mfa.startEnrollment()).toEqual({
    secret: 'ABCDEFGHIJKLMNOP',
    account: credentials.email,
  });
  const recoveryCodes = Array.from({ length: 10 }, (_, i) =>
    String(i).padStart(32, 'a'),
  );
  fetcher.mockResolvedValueOnce(
    response({ ...session(), recovery_codes: recoveryCodes }),
  );
  expect(await client.mfa.confirmEnrollment('123456')).toEqual({
    recoveryCodes,
  });
  expect((await client.auth.getSession()).data.session?.mfa_required).toBe(
    true,
  );
  expect(events).not.toContain(false);
  expect(records.size).toBe(0);
  await client.mfa.finishEnrollment();
  expect((await client.auth.getSession()).data.session?.mfa_required).toBe(
    false,
  );
  expect(events).toContain(false);
  expect([...records.values()].join('')).not.toContain(recoveryCodes[0]);
});

it('does not allow MFA enrollment or confirmation without a restricted session', async () => {
  const { client, fetcher } = setup();
  await expect(client.mfa.startEnrollment()).rejects.toMatchObject({
    status: 401,
  });
  await expect(client.mfa.confirmEnrollment('123456')).rejects.toMatchObject({
    status: 401,
  });
  await expect(client.mfa.finishEnrollment()).rejects.toMatchObject({
    status: 401,
  });
  expect(fetcher).not.toHaveBeenCalled();
});

it('serializes logout behind a pending refresh, then removes and revokes the rotated session', async () => {
  const { client, fetcher, records, advance } = setup();
  fetcher.mockResolvedValueOnce(response(session()));
  await client.auth.signInWithPassword(credentials);
  advance(1200000);
  let resolve!: (value: ReturnType<typeof response>) => void;
  fetcher.mockReturnValueOnce(
    new Promise((done) => {
      resolve = done;
    }),
  );
  const refresh = client.auth.getSession();
  await Promise.resolve();
  const logout = client.auth.signOut({ scope: 'local' });
  fetcher.mockResolvedValueOnce(response(null, 204));
  resolve(response(session()));
  await refresh;
  expect(await logout).toEqual({ error: null });
  expect(records.size).toBe(0);
  expect((await client.auth.getSession()).data.session).toBeNull();
});

it('expires enrollment instead of refreshing its five-minute window', async () => {
  const { client, fetcher, advance } = setup();
  fetcher.mockResolvedValueOnce(response(session({ mfa_required: true })));
  await client.auth.signInWithPassword(credentials);
  advance(300000);
  expect((await client.auth.getSession()).data.session).toBeNull();
  expect(fetcher).toHaveBeenCalledTimes(1);
});

it.each([
  'http://remote.example/api/v1',
  'https://user:pass@example.test/api/v1',
  'https://example.test',
  'https://example.test/api/v1?key=x',
])('rejects an unsafe authentication destination: %s', (url) => {
  expect(() => createAquaBloomAuthClient({ baseUrl: url })).toThrow();
});
