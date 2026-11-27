import { z } from 'zod';
import type { AuthSession, MfaClient } from '../../domain/auth/auth';
import type { LoginCredentials } from '../../domain/auth/loginSchema';
import type { RegistrationClient } from '../../domain/auth/registration';
import {
  AquaBloomAuthError,
  authRoot,
  createAuthRequest,
  readAuthResponse,
  sessionResponse,
  type SessionResponse,
} from './aquabloomAuthApi';

type Storage = {
  getItem: (key: string) => Promise<string | null>;
  setItem: (key: string, value: string) => Promise<void>;
  removeItem: (key: string) => Promise<void>;
};
const storageKey = 'aquabloom.api.session.v1';
const savedSession = z
  .object({
    version: z.literal(1),
    baseUrl: z.string(),
    refreshToken: z.string().regex(/^[A-Za-z0-9_-]{32,512}$/),
  })
  .strict();

export function createAquaBloomAuthClient({
  baseUrl,
  storage,
  fetcher = fetch,
  now = Date.now,
  isDevelopment = false,
}: {
  baseUrl: string;
  storage?: Storage;
  fetcher?: typeof fetch;
  now?: () => number;
  isDevelopment?: boolean;
}) {
  const root = authRoot(baseUrl, isDevelopment);
  const request = createAuthRequest(root, fetcher);
  const listeners = new Set<
    (event: string, session: AuthSession | null) => void
  >();
  let current: AuthSession | null = null;
  let expiresAt = 0;
  let refreshToken: string | null = null;
  let loaded = false;
  let staged: SessionResponse | null = null;
  let stagedAt = 0;
  let refreshTimer: ReturnType<typeof setInterval> | null = null;
  let queue: Promise<unknown> = Promise.resolve();
  // Rotating refresh tokens and logout must never race each other.
  function exclusive<T>(operation: () => Promise<T>): Promise<T> {
    const result = queue.then(operation);
    queue = result.catch(() => undefined);
    return result;
  }
  function emit(event: string) {
    listeners.forEach((listener) => listener(event, current));
  }
  async function clear() {
    current = null;
    staged = null;
    refreshToken = null;
    expiresAt = 0;
    loaded = true;
    emit('SIGNED_OUT');
    await storage?.removeItem(storageKey);
  }
  async function revoke(token: string) {
    await request('/logout', undefined, token);
  }
  async function commit(value: SessionResponse) {
    try {
      if (value.mfa_required) {
        await storage?.removeItem(storageKey);
      } else {
        await storage?.setItem(
          storageKey,
          JSON.stringify({
            version: 1,
            baseUrl: root,
            refreshToken: value.refresh_token,
          }),
        );
      }
    } catch {
      await revoke(value.access_token).catch(() => undefined);
      await clear().catch(() => undefined);
      throw new AquaBloomAuthError(0, 'storage_failed');
    }
    loaded = true;
    refreshToken = value.refresh_token;
    expiresAt =
      now() +
      Math.min(value.expires_in, value.mfa_required ? 300 : 3600) * 1000;
    current = {
      access_token: value.access_token,
      mfa_required: value.mfa_required,
      user: { ...value.user, user_metadata: {} },
    };
    emit('SIGNED_IN');
    return current;
  }
  async function ensureSession(): Promise<AuthSession | null> {
    if (staged) return current; // Keep recovery codes visible until acknowledged.
    if (!loaded) {
      const raw = await storage?.getItem(storageKey);
      if (raw) {
        let saved;
        try {
          saved = savedSession.safeParse(JSON.parse(raw));
        } catch {
          /* invalid local record */
        }
        if (!saved?.success || saved.data.baseUrl !== root) {
          await clear();
          return null;
        }
        refreshToken = saved.data.refreshToken;
      }
      loaded = true;
    }
    if (current && now() < expiresAt - 30000) return current;
    if (current?.mfa_required) {
      await clear();
      return null;
    }
    if (!refreshToken) return null;
    try {
      return await commit(
        readAuthResponse(
          sessionResponse,
          await request('/refresh', { refresh_token: refreshToken }),
        ),
      );
    } catch (error) {
      if (error instanceof AquaBloomAuthError && error.status === 401) {
        await clear();
        return null;
      }
      throw error;
    }
  }
  const mfa: MfaClient = {
    startEnrollment: () =>
      exclusive(async () => {
        const session = await ensureSession();
        if (!session?.mfa_required || !session.access_token)
          throw new AquaBloomAuthError(401, 'session_required');
        const data = readAuthResponse(
          z.object({
            provisioning_uri: z.string().max(2048),
            enabled: z.literal(false),
          }),
          await request('/mfa/enroll', undefined, session.access_token),
        );
        const uri = new URL(data.provisioning_uri);
        const secret = uri.searchParams.get('secret');
        if (
          uri.protocol !== 'otpauth:' ||
          uri.hostname !== 'totp' ||
          uri.searchParams.get('issuer') !== 'AquaBloom' ||
          !secret ||
          !/^[A-Z2-7]{16,128}$/.test(secret)
        ) {
          throw new AquaBloomAuthError(502, 'invalid_response');
        }
        return { secret, account: session.user.email ?? 'AquaBloom' };
      }),
    confirmEnrollment: (code) =>
      exclusive(async () => {
        if (!/^\d{6}$/.test(code))
          throw new AquaBloomAuthError(400, 'mfa_invalid');
        const session = await ensureSession();
        if (!session?.mfa_required || !session.access_token || staged)
          throw new AquaBloomAuthError(401, 'session_required');
        const response = readAuthResponse(
          sessionResponse.extend({
            mfa_required: z.literal(false),
            recovery_codes: z
              .array(z.string().regex(/^[A-Za-z0-9_-]{32}$/))
              .length(10),
          }),
          await request('/mfa/confirm', { code }, session.access_token),
        );
        if (response.user.id !== session.user.id)
          throw new AquaBloomAuthError(502, 'invalid_response');
        staged = response;
        stagedAt = now();
        return { recoveryCodes: response.recovery_codes };
      }),
    finishEnrollment: () =>
      exclusive(async () => {
        if (!staged) throw new AquaBloomAuthError(401, 'session_required');
        const response = staged;
        staged = null;
        const remaining =
          response.expires_in - Math.ceil((now() - stagedAt) / 1000);
        if (remaining <= 30) {
          await clear();
          throw new AquaBloomAuthError(401, 'session_required');
        }
        await commit({ ...response, expires_in: remaining });
      }),
  };
  const auth = {
    getSession: () =>
      exclusive(async () => {
        try {
          return { data: { session: await ensureSession() }, error: null };
        } catch {
          return {
            data: { session: null },
            error: new AquaBloomAuthError(0, 'connection_failed'),
          };
        }
      }),
    onAuthStateChange(
      listener: (event: string, session: AuthSession | null) => void,
    ) {
      listeners.add(listener);
      return {
        data: {
          subscription: {
            unsubscribe: () => {
              listeners.delete(listener);
            },
          },
        },
      };
    },
    signInWithPassword: (credentials: LoginCredentials) =>
      exclusive(async () => {
        try {
          const previous = staged?.access_token ?? current?.access_token;
          await clear();
          if (previous) await revoke(previous).catch(() => undefined);
          const value = readAuthResponse(
            sessionResponse,
            await request('/login', {
              email: credentials.email,
              password: credentials.password,
              ...(credentials.secondFactor
                ? { second_factor: credentials.secondFactor }
                : {}),
            }),
          );
          await commit(value);
          return { error: null };
        } catch (error) {
          return {
            error:
              error instanceof AquaBloomAuthError
                ? error
                : new AquaBloomAuthError(0, 'storage_failed'),
          };
        }
      }),
    // Public registration is disabled in the deployed environment.
    signUp: (async () => ({
      data: { session: null },
      error: new AquaBloomAuthError(403, 'registration_disabled'),
    })) as RegistrationClient['auth']['signUp'],
    signOut: (_options: { scope: 'local' }) =>
      exclusive(async () => {
        try {
          const token =
            staged?.access_token ?? (await ensureSession())?.access_token;
          await clear();
          if (token) await revoke(token);
          return { error: null };
        } catch {
          await clear().catch(() => undefined);
          return { error: new AquaBloomAuthError(0, 'logout_failed') };
        }
      }),
    startAutoRefresh: async () => {
      await exclusive(async () => {
        const session = await ensureSession();
        if (session?.access_token && !session.mfa_required && !staged) {
          try {
            await request('/me', undefined, session.access_token);
          } catch (error) {
            if (
              error instanceof AquaBloomAuthError &&
              [401, 403].includes(error.status)
            )
              await clear();
            else throw error;
          }
        }
      });
      if (!refreshTimer)
        refreshTimer = setInterval(() => {
          void auth.getSession();
        }, 60000);
    },
    stopAutoRefresh: async () => {
      if (refreshTimer) clearInterval(refreshTimer);
      refreshTimer = null;
    },
  };
  return { auth, mfa };
}
