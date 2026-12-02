import * as SecureStore from 'expo-secure-store';
import {
  createGatewayAuthClient,
  gatewaySessionStorageKey,
  resolveGatewayAuthBaseUrl,
} from '../auth/gatewayAuth';
import { sessionStorage } from '../auth/sessionStorage';

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function gatewaySession(
  overrides: Partial<{
    access_token: string;
    refresh_token: string;
    expires_in: number;
    mfa_required: boolean;
    id: string;
    email: string;
  }> = {},
) {
  return {
    access_token: overrides.access_token ?? 'gw-access-1',
    token_type: 'bearer',
    expires_in: overrides.expires_in ?? 3600,
    refresh_token: overrides.refresh_token ?? 'gw-refresh-1',
    mfa_required: overrides.mfa_required ?? false,
    user: {
      id: overrides.id ?? '33333333-3333-4333-8333-333333333333',
      email: overrides.email ?? 'field@example.test',
      app_metadata: {
        role: 'researcher',
        auth_provider: 'gateway',
      },
    },
  };
}

describe('resolveGatewayAuthBaseUrl', () => {
  it.each([
    [
      'https://api-aquabloom-sur.inf.uct.cl/api/v1',
      'https://api-aquabloom-sur.inf.uct.cl',
    ],
    [
      'https://api-aquabloom-sur.inf.uct.cl/api/v1/',
      'https://api-aquabloom-sur.inf.uct.cl',
    ],
    [
      'https://api-aquabloom-sur.inf.uct.cl/',
      'https://api-aquabloom-sur.inf.uct.cl',
    ],
    [
      'https://proxy.example.com/aquabloom/api/v1',
      'https://proxy.example.com/aquabloom',
    ],
    [
      'https://proxy.example.com/aquabloom/api/v1/',
      'https://proxy.example.com/aquabloom',
    ],
    [
      'https://proxy.example.com/aquabloom',
      'https://proxy.example.com/aquabloom',
    ],
  ])('normalizes %s to %s', (input, expected) => {
    expect(resolveGatewayAuthBaseUrl(input)).toBe(expected);
  });

  it('produces SecureStore-safe keys scoped per gateway base URL', () => {
    const prod = gatewaySessionStorageKey(
      'https://api-aquabloom-sur.inf.uct.cl',
    );
    const staging = gatewaySessionStorageKey(
      'https://proxy.example.com/aquabloom',
    );
    expect(prod).toMatch(/^[A-Za-z0-9._-]+$/);
    expect(staging).toMatch(/^[A-Za-z0-9._-]+$/);
    expect(prod).not.toBe(staging);
  });
});

describe('createGatewayAuthClient', () => {
  const store = new Map<string, string>();

  beforeEach(() => {
    store.clear();
    jest
      .spyOn(SecureStore, 'getItemAsync')
      .mockImplementation(async (key) => store.get(key) ?? null);
    jest
      .spyOn(SecureStore, 'setItemAsync')
      .mockImplementation(async (key, value) => {
        store.set(key, value);
      });
    jest
      .spyOn(SecureStore, 'deleteItemAsync')
      .mockImplementation(async (key) => {
        store.delete(key);
      });
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('logs in via POST /auth/login, persists via SecureStore, restores on restart, and revokes on logout', async () => {
    let clock = 1_700_000_000_000;
    const transport = jest.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        expect(init?.redirect).toBe('error');
        if (url === 'https://proxy.example.com/aquabloom/auth/login') {
          expect(init?.method).toBe('POST');
          expect(JSON.parse(String(init?.body))).toEqual({
            email: 'field@example.test',
            password: 'secret-password',
          });
          return jsonResponse(gatewaySession());
        }
        if (url === 'https://proxy.example.com/aquabloom/auth/logout') {
          expect(init?.method).toBe('POST');
          expect(new Headers(init?.headers).get('Authorization')).toBe(
            'Bearer gw-access-1',
          );
          expect(init?.body).toBeUndefined();
          return new Response(null, { status: 204 });
        }
        throw new Error(`Unexpected request: ${url}`);
      },
    );

    const makeClient = () =>
      createGatewayAuthClient({
        baseUrl: 'https://proxy.example.com/aquabloom/api/v1',
        storage: sessionStorage,
        persistSession: true,
        fetcher: transport,
        now: () => clock,
      });

    const first = makeClient();
    const events: string[] = [];
    const {
      data: { subscription },
    } = first.auth.onAuthStateChange((event) => events.push(event));

    const signedIn = await first.auth.signInWithPassword({
      email: 'field@example.test',
      password: 'secret-password',
    });
    expect(signedIn.error).toBeNull();
    expect(signedIn.data.session?.access_token).toBe('gw-access-1');
    expect(signedIn.data.user?.email).toBe('field@example.test');
    expect(signedIn.data.user?.user_metadata).toEqual({});
    expect(events).toEqual(['SIGNED_IN']);
    expect(SecureStore.setItemAsync).toHaveBeenCalledWith(
      expect.stringMatching(/^aquabloom\.gateway\.session\./),
      expect.any(String),
      { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY },
    );

    subscription.unsubscribe();

    // Restart: new client hydrates persisted session without another network request.
    const restarted = makeClient();
    const restored = await restarted.auth.getSession();
    expect(restored.error).toBeNull();
    expect(restored.data.session?.access_token).toBe('gw-access-1');
    expect(restored.data.session?.user.id).toBe(
      '33333333-3333-4333-8333-333333333333',
    );
    expect(transport).toHaveBeenCalledTimes(1);

    // Logout calls POST /auth/logout and removes persisted session.
    const logoutResult = await restarted.auth.signOut({ scope: 'local' });
    expect(logoutResult.error).toBeNull();
    expect(store.size).toBe(0);
    expect((await makeClient().auth.getSession()).data.session).toBeNull();
  });

  it('keeps sessions in memory only when persistSession is false (web policy)', async () => {
    const transport = jest.fn(async () => jsonResponse(gatewaySession()));
    const client = createGatewayAuthClient({
      baseUrl: 'https://api-aquabloom-sur.inf.uct.cl/api/v1',
      storage: sessionStorage,
      persistSession: false,
      fetcher: transport,
    });

    const result = await client.auth.signInWithPassword({
      email: 'field@example.test',
      password: 'secret-password',
    });
    expect(result.error).toBeNull();
    expect(SecureStore.setItemAsync).not.toHaveBeenCalled();
    expect(store.size).toBe(0);
    expect((await client.auth.getSession()).data.session?.access_token).toBe(
      'gw-access-1',
    );
  });

  it('parses deployed gateway error payloads (details.code) and supports second_factor resend', async () => {
    const transport = jest
      .fn()
      .mockResolvedValueOnce(
        jsonResponse(
          {
            error: 'Unauthorized',
            message: 'MFA verification required',
            details: { code: 'MFA_REQUIRED' },
            correlation_id: 'corr-1',
          },
          401,
        ),
      )
      .mockResolvedValueOnce(
        jsonResponse(
          {
            error: 'Unauthorized',
            message: 'Invalid code',
            details: { code: 'INVALID_SECOND_FACTOR' },
            correlation_id: 'corr-2',
          },
          401,
        ),
      )
      .mockResolvedValueOnce(jsonResponse(gatewaySession()));

    const client = createGatewayAuthClient({
      baseUrl: 'https://api-aquabloom-sur.inf.uct.cl/api/v1',
      persistSession: false,
      fetcher: transport,
    });

    const firstAttempt = await client.auth.signInWithPassword({
      email: 'field@example.test',
      password: 'secret-password',
    });
    expect(firstAttempt.data.session).toBeNull();
    expect(firstAttempt.error).toMatchObject({
      status: 401,
      code: 'MFA_REQUIRED',
    });

    const secondAttempt = await client.auth.signInWithPassword({
      email: 'field@example.test',
      password: 'secret-password',
      secondFactor: '000000',
    });
    expect(secondAttempt.data.session).toBeNull();
    expect(secondAttempt.error).toMatchObject({
      status: 401,
      code: 'INVALID_SECOND_FACTOR',
    });

    const thirdAttempt = await client.auth.signInWithPassword({
      email: 'field@example.test',
      password: 'secret-password',
      secondFactor: ' 123456 ',
    });
    expect(thirdAttempt.error).toBeNull();
    expect(thirdAttempt.data.session?.access_token).toBe('gw-access-1');
    expect(JSON.parse(String(transport.mock.calls[2][1]?.body))).toEqual({
      email: 'field@example.test',
      password: 'secret-password',
      second_factor: '123456',
    });
  });

  it('rejects and never stores or emits sessions with mfa_required: true', async () => {
    const transport = jest.fn(async () =>
      jsonResponse(gatewaySession({ mfa_required: true })),
    );
    const client = createGatewayAuthClient({
      baseUrl: 'https://api-aquabloom-sur.inf.uct.cl/api/v1',
      storage: sessionStorage,
      persistSession: true,
      fetcher: transport,
    });
    const listener = jest.fn();
    client.auth.onAuthStateChange(listener);

    const result = await client.auth.signInWithPassword({
      email: 'admin@example.test',
      password: 'secret-password',
    });
    expect(result.data.session).toBeNull();
    expect(result.error).toMatchObject({
      status: 403,
      code: 'MFA_ENROLLMENT_REQUIRED',
    });
    expect(store.size).toBe(0);
    expect(listener).not.toHaveBeenCalled();
    expect((await client.auth.getSession()).data.session).toBeNull();
  });

  it('deduplicates concurrent token refreshes and emits TOKEN_REFRESHED', async () => {
    let clock = 1_700_000_000_000;
    const transport = jest
      .fn()
      .mockResolvedValueOnce(jsonResponse(gatewaySession({ expires_in: 300 })))
      .mockResolvedValueOnce(
        jsonResponse(
          gatewaySession({
            access_token: 'gw-access-2',
            refresh_token: 'gw-refresh-2',
            expires_in: 3600,
          }),
        ),
      );

    const client = createGatewayAuthClient({
      baseUrl: 'https://api-aquabloom-sur.inf.uct.cl/api/v1',
      storage: sessionStorage,
      persistSession: true,
      fetcher: transport,
      now: () => clock,
    });

    await client.auth.signInWithPassword({
      email: 'field@example.test',
      password: 'secret-password',
    });

    const events: string[] = [];
    client.auth.onAuthStateChange((event) => events.push(event));

    // Advance into the refresh window (expires_in 300 -> margin 60s -> due at +240s).
    clock += 250 * 1000;

    const [a, b] = await Promise.all([
      client.auth.getSession(),
      client.auth.getSession(),
    ]);

    expect(a.data.session?.access_token).toBe('gw-access-2');
    expect(b.data.session?.access_token).toBe('gw-access-2');
    expect(transport).toHaveBeenCalledTimes(2);
    expect(transport.mock.calls[1][0]).toBe(
      'https://api-aquabloom-sur.inf.uct.cl/auth/refresh',
    );
    expect(JSON.parse(String(transport.mock.calls[1][1]?.body))).toEqual({
      refresh_token: 'gw-refresh-1',
    });
    expect(events).toEqual(['TOKEN_REFRESHED']);
  });

  it('revokes the refreshed session and clears storage when logout overlaps refresh', async () => {
    let clock = Date.now();
    const transport = jest
      .fn()
      .mockResolvedValueOnce(jsonResponse(gatewaySession({ expires_in: 300 })))
      .mockResolvedValueOnce(
        jsonResponse(gatewaySession({ access_token: 'gw-access-2' })),
      )
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    const client = createGatewayAuthClient({
      baseUrl: 'https://api.example.test/api/v1',
      storage: sessionStorage,
      persistSession: true,
      fetcher: transport,
      now: () => clock,
    });
    await client.auth.signInWithPassword({
      email: 'field@example.test',
      password: 'fixture-password',
    });

    let commitRefresh!: () => void;
    const refreshWriteStarted = new Promise<void>((started) => {
      jest.mocked(SecureStore.setItemAsync).mockImplementationOnce(
        (key, value) =>
          new Promise<void>((resolve) => {
            commitRefresh = () => {
              store.set(key, value);
              resolve();
            };
            started();
          }),
      );
    });
    clock += 250_000;
    const refresh = client.auth.getSession();
    await refreshWriteStarted;
    const logout = client.auth.signOut();
    await Promise.resolve();
    commitRefresh();

    await refresh;
    expect(await logout).toEqual({ error: null });
    const [url, init] = transport.mock.calls[2];
    expect(url).toBe('https://api.example.test/auth/logout');
    expect(new Headers(init?.headers).get('Authorization')).toBe(
      'Bearer gw-access-2',
    );
    expect(store.size).toBe(0);
    expect((await client.auth.getSession()).data.session).toBeNull();
  });

  it('preserves local persisted session when refresh fails offline, and clears it on 401 refresh rejection', async () => {
    let clock = 1_700_000_000_000;
    const transport = jest
      .fn()
      .mockResolvedValueOnce(jsonResponse(gatewaySession({ expires_in: 300 })))
      .mockRejectedValueOnce(new TypeError('Network request failed'))
      .mockResolvedValueOnce(
        jsonResponse(
          {
            error: 'Unauthorized',
            message: 'Refresh token revoked',
            details: { code: 'INVALID_CREDENTIALS' },
          },
          401,
        ),
      );

    const client = createGatewayAuthClient({
      baseUrl: 'https://api-aquabloom-sur.inf.uct.cl/api/v1',
      storage: sessionStorage,
      persistSession: true,
      fetcher: transport,
      now: () => clock,
    });

    await client.auth.signInWithPassword({
      email: 'field@example.test',
      password: 'secret-password',
    });
    const events: string[] = [];
    client.auth.onAuthStateChange((event) => events.push(event));

    // Move past expiry while offline: local session stays preserved.
    clock += 400 * 1000;
    const offlineRead = await client.auth.getSession();
    expect(offlineRead.error).toBeNull();
    expect(offlineRead.data.session?.access_token).toBe('gw-access-1');
    expect(store.size).toBe(1);
    expect(events).toEqual([]);

    // Back online, server rejects refresh with 401: session is cleared and SIGNED_OUT emitted.
    const revokedRead = await client.auth.getSession();
    expect(revokedRead.error).toBeNull();
    expect(revokedRead.data.session).toBeNull();
    expect(store.size).toBe(0);
    expect(events).toEqual(['SIGNED_OUT']);
  });

  it('preserves session when logout fails due to network error and clears local session if logout returns 401', async () => {
    const transport = jest
      .fn()
      .mockResolvedValueOnce(jsonResponse(gatewaySession()))
      .mockRejectedValueOnce(new TypeError('Network request failed'))
      .mockResolvedValueOnce(jsonResponse({ message: 'Expired' }, 401));

    const client = createGatewayAuthClient({
      baseUrl: 'https://api-aquabloom-sur.inf.uct.cl/api/v1',
      storage: sessionStorage,
      persistSession: true,
      fetcher: transport,
    });

    await client.auth.signInWithPassword({
      email: 'field@example.test',
      password: 'secret-password',
    });

    const failedLogout = await client.auth.signOut({ scope: 'local' });
    expect(failedLogout.error).toMatchObject({ code: 'network_error' });
    expect(store.size).toBe(1);
    expect((await client.auth.getSession()).data.session?.access_token).toBe(
      'gw-access-1',
    );

    const expiredLogout = await client.auth.signOut({ scope: 'local' });
    expect(expiredLogout.error).toBeNull();
    expect(store.size).toBe(0);
    expect((await client.auth.getSession()).data.session).toBeNull();
  });

  it('propagates SecureStore failures instead of falling back to unencrypted storage', async () => {
    const transport = jest.fn(async () => jsonResponse(gatewaySession()));
    jest
      .mocked(SecureStore.setItemAsync)
      .mockRejectedValueOnce(new Error('keychain unavailable'));

    const client = createGatewayAuthClient({
      baseUrl: 'https://api-aquabloom-sur.inf.uct.cl/api/v1',
      storage: sessionStorage,
      persistSession: true,
      fetcher: transport,
    });

    const result = await client.auth.signInWithPassword({
      email: 'field@example.test',
      password: 'secret-password',
    });
    expect(result.data.session).toBeNull();
    expect(result.error?.message).toBe('keychain unavailable');
    expect((await client.auth.getSession()).data.session).toBeNull();
  });

  it('runs foreground auto-refresh after login and cancels timers on stopAutoRefresh', async () => {
    jest.useFakeTimers();
    let clock = 1_700_000_000_000;
    const transport = jest
      .fn()
      .mockResolvedValueOnce(jsonResponse(gatewaySession({ expires_in: 300 })))
      .mockResolvedValueOnce(
        jsonResponse(
          gatewaySession({
            access_token: 'gw-access-refreshed',
            refresh_token: 'gw-refresh-2',
            expires_in: 3600,
          }),
        ),
      );

    const client = createGatewayAuthClient({
      baseUrl: 'https://api-aquabloom-sur.inf.uct.cl/api/v1',
      persistSession: false,
      fetcher: transport,
      now: () => clock,
    });

    // SessionLifecycle activates before the user signs in.
    await client.auth.startAutoRefresh();
    await client.auth.signInWithPassword({
      email: 'field@example.test',
      password: 'secret-password',
    });

    const events: string[] = [];
    client.auth.onAuthStateChange((event) => events.push(event));

    // Advance 240s to hit refresh threshold (300s - 60s margin).
    clock += 240 * 1000;
    await jest.advanceTimersByTimeAsync(240 * 1000);

    expect(events).toEqual(['TOKEN_REFRESHED']);
    expect((await client.auth.getSession()).data.session?.access_token).toBe(
      'gw-access-refreshed',
    );

    // Stop auto-refresh when entering background; no further refresh calls occur.
    await client.auth.stopAutoRefresh();
    clock += 4000 * 1000;
    await jest.advanceTimersByTimeAsync(4000 * 1000);
    expect(transport).toHaveBeenCalledTimes(2);
  });

  it('clears malformed or mfa_required persisted payloads safely on hydration', async () => {
    const key = gatewaySessionStorageKey(
      'https://api-aquabloom-sur.inf.uct.cl',
    );
    store.set(key, '{"broken":true}');

    const client = createGatewayAuthClient({
      baseUrl: 'https://api-aquabloom-sur.inf.uct.cl/api/v1',
      storage: sessionStorage,
      persistSession: true,
      fetcher: jest.fn(),
    });

    const result = await client.auth.getSession();
    expect(result).toEqual({ data: { session: null }, error: null });
    expect(store.has(key)).toBe(false);

    store.set(
      key,
      JSON.stringify({
        ...gatewaySession({ mfa_required: true }),
        expires_at: Math.floor(Date.now() / 1000) + 3600,
      }),
    );
    const secondClient = createGatewayAuthClient({
      baseUrl: 'https://api-aquabloom-sur.inf.uct.cl/api/v1',
      storage: sessionStorage,
      persistSession: true,
      fetcher: jest.fn(),
    });
    expect(await secondClient.auth.getSession()).toEqual({
      data: { session: null },
      error: null,
    });
    expect(store.has(key)).toBe(false);
  });

  it('clears the session if refresh returns mfa_required: true', async () => {
    let clock = 1_700_000_000_000;
    const transport = jest
      .fn()
      .mockResolvedValueOnce(jsonResponse(gatewaySession({ expires_in: 300 })))
      .mockResolvedValueOnce(
        jsonResponse(gatewaySession({ mfa_required: true })),
      );

    const client = createGatewayAuthClient({
      baseUrl: 'https://api-aquabloom-sur.inf.uct.cl/api/v1',
      storage: sessionStorage,
      persistSession: true,
      fetcher: transport,
      now: () => clock,
    });

    await client.auth.signInWithPassword({
      email: 'field@example.test',
      password: 'secret-password',
    });
    const events: string[] = [];
    client.auth.onAuthStateChange((event) => events.push(event));

    clock += 260 * 1000;
    const refreshed = await client.auth.getSession();
    expect(refreshed).toEqual({ data: { session: null }, error: null });
    expect(store.size).toBe(0);
    expect(events).toEqual(['SIGNED_OUT']);
  });

  it('returns request_timeout when an auth request exceeds timeoutMs', async () => {
    jest.useFakeTimers();
    const transport = jest.fn(
      (_input: RequestInfo | URL, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            reject(new DOMException('Aborted', 'AbortError'));
          });
        }),
    );

    const client = createGatewayAuthClient({
      baseUrl: 'https://api-aquabloom-sur.inf.uct.cl/api/v1',
      persistSession: false,
      fetcher: transport,
      timeoutMs: 500,
    });

    const pending = client.auth.signInWithPassword({
      email: 'field@example.test',
      password: 'secret-password',
    });
    await jest.advanceTimersByTimeAsync(500);
    const result = await pending;
    expect(result.data.session).toBeNull();
    expect(result.error).toMatchObject({ code: 'request_timeout' });
  });
});
