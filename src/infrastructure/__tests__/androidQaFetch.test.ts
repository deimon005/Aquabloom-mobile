/** @jest-environment node */

import { createClient } from '@supabase/supabase-js';
import {
  androidQaFetch,
  createAndroidQaFetch,
  qaExpiringSessionEmail,
  qaExpiringSessionTtlSeconds,
} from '../http/androidQaFetch';

jest.mock('../../config/androidQa', () => ({
  androidQa: true,
  qaApiUrl: 'https://api.aquabloom.invalid',
  qaAuthUrl: 'https://auth.aquabloom.invalid',
}));

const authTokenEndpoint =
  'https://auth.aquabloom.invalid/auth/v1/token?grant_type=password';
const authRefreshEndpoint =
  'https://auth.aquabloom.invalid/auth/v1/token?grant_type=refresh_token';

function createMemoryStorage() {
  const entries = new Map<string, string>();
  return {
    entries,
    getItem: async (key: string) => entries.get(key) ?? null,
    setItem: async (key: string, value: string) => {
      entries.set(key, value);
    },
    removeItem: async (key: string) => {
      entries.delete(key);
    },
  };
}

function createQaSupabaseClient(
  fetcher: typeof fetch,
  storage: ReturnType<typeof createMemoryStorage>,
) {
  return createClient(
    'https://auth.aquabloom.invalid',
    'sb_publishable_aquabloom_qa',
    {
      global: { fetch: fetcher },
      auth: {
        storage,
        persistSession: true,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    },
  );
}

it('reproduces recovery after three catalog failures and rejects unrelated traffic', async () => {
  const catalog = 'https://api.aquabloom.invalid/lakes?page=1&limit=20';
  for (let failure = 0; failure < 3; failure++) {
    expect((await androidQaFetch(catalog)).status).toBe(503);
  }
  const response = await androidQaFetch(catalog);
  expect(response.status).toBe(200);
  const listPayload = await response.json();
  expect(listPayload).toMatchObject({
    items: [{ name: 'Panguipulli (prueba QA)' }],
    total: 1,
  });
  const detailResponse = await androidQaFetch(
    `https://api.aquabloom.invalid/lakes/${listPayload.items[0].id}`,
  );
  expect(detailResponse.status).toBe(200);
  const detailPayload = await detailResponse.json();
  expect(detailPayload.geom).toMatchObject({
    type: 'Polygon',
    coordinates: [
      [
        [-72.42, -39.72],
        [-72.18, -39.72],
        [-72.18, -39.58],
        [-72.42, -39.58],
        [-72.42, -39.72],
      ],
    ],
  });
  expect((await androidQaFetch(catalog, { method: 'POST' })).status).toBe(404);
  expect(
    (await androidQaFetch('https://other.aquabloom.invalid/lakes')).status,
  ).toBe(404);
});

it('accepts the standard smoke account for password and refresh grants', async () => {
  const signIn = (password: string) =>
    androidQaFetch(authTokenEndpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'franco@example.test', password }),
    });

  expect((await signIn('incorrect-password')).status).toBe(400);
  const response = await signIn('fixture-password');
  expect(response.status).toBe(200);
  const session = await response.json();
  expect(session).toMatchObject({
    access_token: 'aquabloom-qa-token',
    refresh_token: 'aquabloom-qa-refresh',
    expires_in: 3600,
    user: { email: 'franco@example.test' },
  });

  const refreshed = await androidQaFetch(authRefreshEndpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refresh_token: session.refresh_token }),
  });
  expect(refreshed.status).toBe(200);
  expect(await refreshed.json()).toMatchObject({
    refresh_token: 'aquabloom-qa-refresh',
    expires_in: 3600,
    user: { email: 'franco@example.test' },
  });
});

it('refuses every QA request when androidQa mode is disabled', async () => {
  const disabledFetch = createAndroidQaFetch({ isEnabled: () => false });
  expect(
    (await disabledFetch('https://api.aquabloom.invalid/health')).status,
  ).toBe(404);
  expect(
    (
      await disabledFetch(authTokenEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: qaExpiringSessionEmail,
          password: 'fixture-password',
        }),
      })
    ).status,
  ).toBe(404);
});

describe('AQU-314 expiring QA session fixture with Supabase JS', () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  it('keeps the brief session usable during proactive refresh, rejects expired refresh, and persists the second session', async () => {
    const startMs = Date.parse('2026-12-03T12:00:00.000Z');
    jest.useFakeTimers({ now: startMs });

    const storage = createMemoryStorage();
    const qaFetch = createAndroidQaFetch({ isEnabled: () => true });
    const client = createQaSupabaseClient(qaFetch, storage);
    const events: { event: string; userId: string | null }[] = [];
    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((event, session) => {
      events.push({ event, userId: session?.user?.id ?? null });
    });

    try {
      const signIn1 = await client.auth.signInWithPassword({
        email: qaExpiringSessionEmail,
        password: 'fixture-password',
      });
      expect(signIn1.error).toBeNull();
      const firstSession = signIn1.data.session;
      expect(firstSession).not.toBeNull();
      expect(firstSession?.expires_in).toBe(qaExpiringSessionTtlSeconds);
      expect(firstSession?.refresh_token).toMatch(
        /^aquabloom-qa-expiring-refresh:\d+$/,
      );

      // Opening ObservationScreen calls getSession() immediately, which is
      // inside Supabase JS's 90s EXPIRY_MARGIN_MS. The proactive refresh must
      // keep the session alive without extending expires_at or triggering the
      // 60s failure cooldown.
      jest.advanceTimersByTime(1000);
      const proactive = await client.auth.getSession();
      expect(proactive.error).toBeNull();
      expect(proactive.data.session?.access_token).toBe(
        'aquabloom-qa-expiring-token',
      );
      expect(proactive.data.session?.expires_at).toBe(firstSession?.expires_at);

      // Once the brief TTL has elapsed, returning to foreground calls
      // startAutoRefresh(), which ticks immediately, receives 400, clears
      // stored credentials, and emits SIGNED_OUT.
      jest.advanceTimersByTime((qaExpiringSessionTtlSeconds + 1) * 1000);
      await client.auth.startAutoRefresh();
      await jest.advanceTimersByTimeAsync(0);
      await client.auth.stopAutoRefresh();

      expect(events.at(-1)).toEqual({ event: 'SIGNED_OUT', userId: null });
      expect(storage.entries.size).toBe(0);
      expect((await client.auth.getSession()).data.session).toBeNull();

      // Reauthentication issues a durable second session for the same account
      // that persists across a cold restart and refreshes without rejection.
      const signIn2 = await client.auth.signInWithPassword({
        email: qaExpiringSessionEmail,
        password: 'fixture-password',
      });
      expect(signIn2.error).toBeNull();
      expect(signIn2.data.session).toMatchObject({
        access_token: 'aquabloom-qa-renewed-token',
        refresh_token: 'aquabloom-qa-renewed-refresh',
        expires_in: 3600,
        user: {
          id: firstSession?.user.id,
          email: qaExpiringSessionEmail,
        },
      });
      expect(storage.entries.size).toBeGreaterThan(0);

      // Simulate a cold process restart reading the same persisted storage.
      const restartedFetch = createAndroidQaFetch({ isEnabled: () => true });
      const restartedClient = createQaSupabaseClient(restartedFetch, storage);
      try {
        const restored = await restartedClient.auth.getSession();
        expect(restored.error).toBeNull();
        expect(restored.data.session?.refresh_token).toBe(
          'aquabloom-qa-renewed-refresh',
        );

        const refreshed = await restartedClient.auth.refreshSession();
        expect(refreshed.error).toBeNull();
        expect(refreshed.data.session?.refresh_token).toBe(
          'aquabloom-qa-renewed-refresh',
        );

        // Explicit sign-out resets the fixture for subsequent runs.
        const signedOut = await restartedClient.auth.signOut();
        expect(signedOut.error).toBeNull();
        expect(storage.entries.size).toBe(0);

        const freshRun = await restartedClient.auth.signInWithPassword({
          email: qaExpiringSessionEmail,
          password: 'fixture-password',
        });
        expect(freshRun.error).toBeNull();
        expect(freshRun.data.session?.refresh_token).toMatch(
          /^aquabloom-qa-expiring-refresh:\d+$/,
        );
      } finally {
        await restartedClient.auth.dispose();
      }
    } finally {
      subscription.unsubscribe();
      await client.auth.dispose();
    }
  });

  it('rejects an expired first refresh token even after a cold restart and renews on reauthentication', async () => {
    const startMs = Date.parse('2026-12-03T12:10:00.000Z');
    jest.useFakeTimers({ now: startMs });

    const storage = createMemoryStorage();
    const firstClient = createQaSupabaseClient(
      createAndroidQaFetch({ isEnabled: () => true }),
      storage,
    );
    try {
      const signIn1 = await firstClient.auth.signInWithPassword({
        email: qaExpiringSessionEmail,
        password: 'fixture-password',
      });
      expect(signIn1.error).toBeNull();
    } finally {
      await firstClient.auth.dispose();
    }

    jest.advanceTimersByTime((qaExpiringSessionTtlSeconds + 2) * 1000);

    const restartedClient = createQaSupabaseClient(
      createAndroidQaFetch({ isEnabled: () => true }),
      storage,
    );
    try {
      const expired = await restartedClient.auth.getSession();
      expect(expired.data.session).toBeNull();
      expect(storage.entries.size).toBe(0);

      const signIn2 = await restartedClient.auth.signInWithPassword({
        email: qaExpiringSessionEmail,
        password: 'fixture-password',
      });
      expect(signIn2.error).toBeNull();
      expect(signIn2.data.session?.refresh_token).toBe(
        'aquabloom-qa-renewed-refresh',
      );
      expect(signIn2.data.session?.expires_in).toBe(3600);
    } finally {
      await restartedClient.auth.dispose();
    }
  });
});
