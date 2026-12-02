import { z } from 'zod';
import type {
  AppAuthClient,
  AuthChangeEvent,
  AuthSession,
  AuthStateChangeCallback,
  AuthStorage,
  SignOutOptions,
} from './types';

const DEFAULT_TIMEOUT_MS = 15_000;
const DEFAULT_REFRESH_RETRY_DELAY_MS = 30_000;
const MAX_REFRESH_MARGIN_SECONDS = 60;
const MAX_TIMEOUT_MS = 2_147_483_647;

export class GatewayAuthError extends Error {
  constructor(
    message: string,
    public readonly status?: number,
    public readonly code?: string,
  ) {
    super(message);
    this.name = 'GatewayAuthError';
  }
}

export type GatewayAuthClientOptions = {
  baseUrl: string;
  storage?: AuthStorage;
  persistSession?: boolean;
  fetcher?: typeof fetch;
  now?: () => number;
  timeoutMs?: number;
  refreshRetryDelayMs?: number;
};

type GatewaySession = AuthSession & {
  expires_at: number;
  mfa_required?: boolean;
};

const gatewayUserSchema = z.object({
  id: z.string().min(1),
  email: z.string().nullable().optional(),
  phone: z.string().nullable().optional(),
  app_metadata: z.record(z.string(), z.unknown()).optional(),
  user_metadata: z.record(z.string(), z.unknown()).optional(),
});

const gatewaySessionResponseSchema = z.object({
  access_token: z.string().min(1),
  refresh_token: z.string().min(1),
  token_type: z.string().min(1).optional(),
  expires_in: z.number().int().positive(),
  mfa_required: z.boolean().optional(),
  user: gatewayUserSchema,
});

const persistedGatewaySessionSchema = gatewaySessionResponseSchema.extend({
  expires_at: z.number().finite().positive(),
});

export function resolveGatewayAuthBaseUrl(apiUrl: string) {
  return apiUrl
    .trim()
    .replace(/\/+$/, '')
    .replace(/\/api\/v1$/, '');
}

function hashStorageNamespace(value: string) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export function gatewaySessionStorageKey(baseUrl: string) {
  return `aquabloom.gateway.session.${hashStorageNamespace(baseUrl)}`;
}

function refreshMarginSeconds(session: GatewaySession) {
  return Math.min(
    MAX_REFRESH_MARGIN_SECONDS,
    Math.floor(session.expires_in * 0.2),
  );
}

function isDueForRefresh(session: GatewaySession, nowSec: number) {
  return nowSec >= session.expires_at - refreshMarginSeconds(session);
}

function toGatewaySession(
  raw: z.infer<typeof gatewaySessionResponseSchema>,
  expiresAt: number,
): GatewaySession {
  const email =
    typeof raw.user.email === 'string' && raw.user.email.trim()
      ? raw.user.email
      : undefined;
  const phone =
    typeof raw.user.phone === 'string' && raw.user.phone.trim()
      ? raw.user.phone
      : undefined;

  return {
    access_token: raw.access_token,
    refresh_token: raw.refresh_token,
    token_type: raw.token_type ?? 'bearer',
    expires_in: raw.expires_in,
    expires_at: expiresAt,
    ...(typeof raw.mfa_required === 'boolean'
      ? { mfa_required: raw.mfa_required }
      : {}),
    user: {
      id: raw.user.id,
      ...(email ? { email } : {}),
      ...(phone ? { phone } : {}),
      app_metadata: raw.user.app_metadata ? { ...raw.user.app_metadata } : {},
      user_metadata: raw.user.user_metadata
        ? { ...raw.user.user_metadata }
        : {},
    },
  };
}

function parseSessionResponse(payload: unknown, nowMs: number): GatewaySession {
  const parsed = gatewaySessionResponseSchema.safeParse(payload);
  if (!parsed.success) {
    throw new GatewayAuthError(
      'Invalid authentication response payload.',
      undefined,
      'invalid_response',
    );
  }
  if (parsed.data.mfa_required) {
    throw new GatewayAuthError(
      'MFA setup is required before using this session.',
      403,
      'MFA_ENROLLMENT_REQUIRED',
    );
  }
  const expiresAt =
    Math.floor(nowMs / 1000) + Math.floor(parsed.data.expires_in);
  return toGatewaySession(parsed.data, expiresAt);
}

function parsePersistedSession(raw: string): GatewaySession | null {
  try {
    const parsed = persistedGatewaySessionSchema.safeParse(JSON.parse(raw));
    if (!parsed.success || parsed.data.mfa_required) return null;
    return toGatewaySession(parsed.data, parsed.data.expires_at);
  } catch {
    return null;
  }
}

function extractGatewayErrorFields(body: unknown): {
  code?: string;
  message?: string;
} {
  if (typeof body !== 'object' || body === null) return {};
  const record = body as Record<string, unknown>;

  let code =
    typeof record.code === 'string'
      ? record.code
      : typeof record.error_code === 'string'
        ? record.error_code
        : undefined;
  let message =
    typeof record.message === 'string'
      ? record.message
      : typeof record.msg === 'string'
        ? record.msg
        : typeof record.error === 'string'
          ? record.error
          : undefined;

  if (typeof record.details === 'object' && record.details !== null) {
    const details = record.details as Record<string, unknown>;
    if (!code && typeof details.code === 'string') code = details.code;
    if (!message && typeof details.message === 'string') {
      message = details.message;
    }
  }

  if (typeof record.detail === 'string') {
    message = message ?? record.detail;
  } else if (Array.isArray(record.detail)) {
    code = code ?? 'validation_error';
    const first = record.detail[0];
    if (
      typeof first === 'object' &&
      first !== null &&
      typeof (first as Record<string, unknown>).msg === 'string'
    ) {
      message = message ?? String((first as Record<string, unknown>).msg);
    }
  } else if (typeof record.detail === 'object' && record.detail !== null) {
    const detail = record.detail as Record<string, unknown>;
    if (!code && typeof detail.code === 'string') code = detail.code;
    if (!message && typeof detail.message === 'string') {
      message = detail.message;
    } else if (!message && typeof detail.detail === 'string') {
      message = detail.detail;
    }
  }

  return { code, message };
}

function classifyGatewayError(
  status: number,
  body: unknown,
  context: 'login' | 'refresh' | 'logout',
) {
  const { code: rawCode, message: rawMessage } =
    extractGatewayErrorFields(body);
  const normalizedCode = rawCode?.trim().toUpperCase();
  const normalizedMessage = (rawMessage ?? '').trim().toLowerCase();
  let code = rawCode?.trim();

  if (
    normalizedCode === 'MFA_REQUIRED' ||
    normalizedMessage === 'mfa_required'
  ) {
    code = 'MFA_REQUIRED';
  } else if (
    normalizedCode === 'INVALID_SECOND_FACTOR' ||
    normalizedMessage === 'invalid_second_factor'
  ) {
    code = 'INVALID_SECOND_FACTOR';
  } else if (
    normalizedCode === 'INVALID_CREDENTIALS' ||
    normalizedMessage === 'invalid_credentials'
  ) {
    code = 'invalid_credentials';
  } else if (!code) {
    if (status === 429) {
      code = 'rate_limit_exceeded';
    } else if (
      (status === 401 || status === 403) &&
      (normalizedMessage.includes('invalid second factor') ||
        normalizedMessage.includes('segundo factor inválido') ||
        normalizedMessage.includes('segundo factor invalido') ||
        normalizedMessage.includes('código inválido') ||
        normalizedMessage.includes('codigo invalido'))
    ) {
      code = 'INVALID_SECOND_FACTOR';
    } else if (
      (status === 401 || status === 403) &&
      (normalizedMessage.includes('mfa') ||
        normalizedMessage.includes('second_factor') ||
        normalizedMessage.includes('second factor') ||
        normalizedMessage.includes('segundo factor') ||
        normalizedMessage.includes('totp'))
    ) {
      code = 'MFA_REQUIRED';
    } else if (
      (status === 401 || status === 403) &&
      (normalizedMessage.includes('email not confirmed') ||
        normalizedMessage.includes('not verified') ||
        normalizedMessage.includes('no confirmado'))
    ) {
      code = 'email_not_confirmed';
    } else if (context === 'login' && status === 401) {
      code = 'invalid_credentials';
    } else if (context === 'refresh' && (status === 401 || status === 403)) {
      code = 'invalid_refresh_token';
    }
  }

  return new GatewayAuthError(
    rawMessage ?? `Authentication request failed (${status}).`,
    status,
    code,
  );
}

function isPermanentRefreshRejection(error: GatewayAuthError) {
  return (
    error.status === 400 ||
    error.status === 401 ||
    error.status === 403 ||
    error.status === 422
  );
}

function toAuthError(error: unknown, fallbackMessage: string) {
  if (error instanceof GatewayAuthError) return error;
  if (error instanceof Error) {
    return new GatewayAuthError(error.message || fallbackMessage);
  }
  return new GatewayAuthError(fallbackMessage);
}

export function createGatewayAuthClient(
  options: GatewayAuthClientOptions,
): AppAuthClient {
  const baseUrl = resolveGatewayAuthBaseUrl(options.baseUrl);
  const storage = options.persistSession ? options.storage : undefined;
  const storageKey = gatewaySessionStorageKey(baseUrl);
  const fetcher = options.fetcher ?? fetch;
  const now = options.now ?? Date.now;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const refreshRetryDelayMs =
    options.refreshRetryDelayMs ?? DEFAULT_REFRESH_RETRY_DELAY_MS;

  let currentSession: GatewaySession | null = null;
  let hydrated = !storage;
  let hydrationPromise: Promise<void> | null = null;
  let refreshPromise: Promise<GatewaySession | null> | null = null;
  let sessionChanges = Promise.resolve();
  let autoRefreshActive = false;
  let refreshTimer: ReturnType<typeof setTimeout> | null = null;
  let nextSubscriptionId = 1;

  const listeners = new Set<{
    id: string;
    callback: AuthStateChangeCallback;
  }>();

  function changeSession<T>(operation: () => Promise<T>): Promise<T> {
    // A pending refresh cannot restore a credential after logout clears storage.
    const result = sessionChanges.then(operation);
    sessionChanges = result.then(
      () => undefined,
      () => undefined,
    );
    return result;
  }

  function emit(event: AuthChangeEvent, session: AuthSession | null) {
    for (const entry of [...listeners]) {
      entry.callback(event, session);
    }
  }

  function clearRefreshTimer() {
    if (refreshTimer !== null) {
      clearTimeout(refreshTimer);
      refreshTimer = null;
    }
  }

  function scheduleRefresh(overrideDelayMs?: number) {
    clearRefreshTimer();
    if (!autoRefreshActive || !currentSession) return;

    const nowSec = Math.floor(now() / 1000);
    const computedDelayMs = Math.max(
      0,
      (currentSession.expires_at -
        refreshMarginSeconds(currentSession) -
        nowSec) *
        1000,
    );
    const delayMs = Math.min(
      overrideDelayMs ?? computedDelayMs,
      MAX_TIMEOUT_MS,
    );

    refreshTimer = setTimeout(() => {
      refreshTimer = null;
      if (!autoRefreshActive) return;
      void refreshCurrentSession({ fromAutoRefresh: true }).catch(
        () => undefined,
      );
    }, delayMs);
  }

  async function requestJson(
    path: '/auth/login' | '/auth/refresh' | '/auth/logout',
    init: { body?: unknown; accessToken?: string },
    context: 'login' | 'refresh' | 'logout',
  ): Promise<{ status: number; body: unknown }> {
    const headers = new Headers();
    headers.set('Accept', 'application/json');
    if (init.body !== undefined) {
      headers.set('Content-Type', 'application/json');
    }
    if (init.accessToken) {
      headers.set('Authorization', `Bearer ${init.accessToken}`);
    }

    const controller = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);

    try {
      const response = await fetcher(`${baseUrl}${path}`, {
        method: 'POST',
        headers,
        redirect: 'error',
        ...(init.body !== undefined ? { body: JSON.stringify(init.body) } : {}),
        signal: controller.signal,
      });

      let body: unknown = null;
      if (response.status !== 204) {
        const text = await response.text();
        if (text) {
          try {
            body = JSON.parse(text);
          } catch {
            if (response.ok) {
              throw new GatewayAuthError(
                'Invalid JSON in authentication response.',
                response.status,
                'invalid_response',
              );
            }
          }
        }
      }

      if (!response.ok) {
        throw classifyGatewayError(response.status, body, context);
      }

      return { status: response.status, body };
    } catch (error) {
      if (timedOut) {
        throw new GatewayAuthError(
          'Authentication request timed out.',
          undefined,
          'request_timeout',
        );
      }
      if (error instanceof GatewayAuthError) throw error;
      throw new GatewayAuthError(
        'Network request failed',
        undefined,
        'network_error',
      );
    } finally {
      clearTimeout(timer);
    }
  }

  async function ensureHydrated(): Promise<void> {
    if (hydrated || !storage) return;
    if (!hydrationPromise) {
      hydrationPromise = (async () => {
        const raw = await storage.getItem(storageKey);
        if (raw !== null) {
          const parsed = parsePersistedSession(raw);
          if (parsed) {
            currentSession = parsed;
          } else {
            await storage.removeItem(storageKey);
            currentSession = null;
          }
        }
        hydrated = true;
      })().finally(() => {
        hydrationPromise = null;
      });
    }
    await hydrationPromise;
  }

  async function clearLocalSession(emitEvent: boolean) {
    if (storage) {
      await storage.removeItem(storageKey);
    }
    currentSession = null;
    hydrated = true;
    clearRefreshTimer();
    if (emitEvent) {
      emit('SIGNED_OUT', null);
    }
  }

  async function refreshCurrentSession(options?: {
    fromAutoRefresh?: boolean;
  }): Promise<GatewaySession | null> {
    if (!currentSession) return null;
    if (refreshPromise) return refreshPromise;

    refreshPromise = changeSession(async () => {
      if (!currentSession) return null;
      if (!isDueForRefresh(currentSession, Math.floor(now() / 1000))) {
        scheduleRefresh();
        return currentSession;
      }
      try {
        const { body } = await requestJson(
          '/auth/refresh',
          { body: { refresh_token: currentSession.refresh_token } },
          'refresh',
        );
        const nextSession = parseSessionResponse(body, now());
        if (storage) {
          await storage.setItem(storageKey, JSON.stringify(nextSession));
        }
        currentSession = nextSession;
        scheduleRefresh();
        emit('TOKEN_REFRESHED', nextSession);
        return nextSession;
      } catch (error) {
        if (!(error instanceof GatewayAuthError)) {
          throw error;
        }
        if (isPermanentRefreshRejection(error)) {
          await clearLocalSession(true);
          return null;
        }
        // Transient network/timeout/5xx failure: preserve local session for offline use.
        if (options?.fromAutoRefresh && autoRefreshActive && currentSession) {
          scheduleRefresh(refreshRetryDelayMs);
        }
        return currentSession;
      }
    }).finally(() => {
      refreshPromise = null;
    });

    return refreshPromise;
  }

  return {
    auth: {
      async getSession() {
        try {
          await ensureHydrated();
        } catch (error) {
          return {
            data: { session: null },
            error: toAuthError(error, 'Failed to read stored session.'),
          };
        }

        if (!currentSession) {
          return { data: { session: null }, error: null };
        }

        const nowSec = Math.floor(now() / 1000);
        if (isDueForRefresh(currentSession, nowSec)) {
          try {
            const refreshed = await refreshCurrentSession();
            return { data: { session: refreshed }, error: null };
          } catch (error) {
            return {
              data: { session: null },
              error: toAuthError(error, 'Failed to persist refreshed session.'),
            };
          }
        }

        return { data: { session: currentSession }, error: null };
      },

      signInWithPassword: (credentials) =>
        changeSession(async () => {
          try {
            await ensureHydrated();
            const secondFactor = credentials.secondFactor?.trim();
            const { body } = await requestJson(
              '/auth/login',
              {
                body: {
                  email: credentials.email,
                  password: credentials.password,
                  ...(secondFactor ? { second_factor: secondFactor } : {}),
                },
              },
              'login',
            );
            const nextSession = parseSessionResponse(body, now());
            if (storage) {
              await storage.setItem(storageKey, JSON.stringify(nextSession));
            }
            currentSession = nextSession;
            hydrated = true;
            scheduleRefresh();
            emit('SIGNED_IN', nextSession);
            return {
              data: { session: nextSession, user: nextSession.user },
              error: null,
            };
          } catch (error) {
            return {
              data: { session: null, user: null },
              error: toAuthError(error, 'Authentication failed.'),
            };
          }
        }),

      signOut: (_options?: SignOutOptions) =>
        changeSession(async () => {
          try {
            await ensureHydrated();
          } catch (error) {
            return {
              error: toAuthError(error, 'Failed to read stored session.'),
            };
          }

          const activeSession = currentSession;
          if (activeSession) {
            try {
              await requestJson(
                '/auth/logout',
                { accessToken: activeSession.access_token },
                'logout',
              );
            } catch (error) {
              if (!(
                error instanceof GatewayAuthError && error.status === 401
              )) {
                return {
                  error: toAuthError(error, 'Failed to revoke session.'),
                };
              }
            }
          }

          try {
            await clearLocalSession(true);
            return { error: null };
          } catch (error) {
            return {
              error: toAuthError(error, 'Failed to clear stored session.'),
            };
          }
        }),

      onAuthStateChange(callback) {
        const entry = {
          id: `gateway-auth-${nextSubscriptionId++}`,
          callback,
        };
        listeners.add(entry);
        return {
          data: {
            subscription: {
              id: entry.id,
              unsubscribe: () => {
                listeners.delete(entry);
              },
            },
          },
        };
      },

      async startAutoRefresh() {
        autoRefreshActive = true;
        try {
          await ensureHydrated();
        } catch {
          return;
        }
        if (!autoRefreshActive || !currentSession) return;

        const nowSec = Math.floor(now() / 1000);
        if (isDueForRefresh(currentSession, nowSec)) {
          try {
            await refreshCurrentSession({ fromAutoRefresh: true });
          } catch {
            // Foreground refresh failures must not crash lifecycle transitions.
          }
        } else {
          scheduleRefresh();
        }
      },

      async stopAutoRefresh() {
        autoRefreshActive = false;
        clearRefreshTimer();
      },
    },
  };
}
