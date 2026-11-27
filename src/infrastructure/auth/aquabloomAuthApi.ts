import { z } from 'zod';

export class AquaBloomAuthError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
  ) {
    super('No se pudo completar la autenticación.');
    this.name = 'AquaBloomAuthError';
  }
}

export const sessionResponse = z.object({
  access_token: z.string().min(32).max(4096),
  refresh_token: z.string().regex(/^[A-Za-z0-9_-]{32,512}$/),
  token_type: z.literal('bearer'),
  expires_in: z.number().int().min(1).max(3600),
  mfa_required: z.boolean(),
  user: z.object({
    id: z.string().uuid(),
    email: z.string().email(),
    app_metadata: z.object({
      role: z.string().min(1).max(64),
      auth_provider: z.literal('aquabloom'),
    }),
  }),
});
export type SessionResponse = z.infer<typeof sessionResponse>;

// Do not include validation errors or server bodies in UI errors: they can
// contain credentials, provisioning keys or tokens.
export function readAuthResponse<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) throw new AquaBloomAuthError(502, 'invalid_response');
  return result.data;
}

export function authRoot(baseUrl: string, isDevelopment = false) {
  const url = new URL(baseUrl);
  const local = ['localhost', '127.0.0.1', '10.0.2.2', '[::1]'].includes(
    url.hostname,
  );
  if (
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    !url.pathname.replace(/\/$/, '').endsWith('/api/v1') ||
    (url.protocol !== 'https:' &&
      !(isDevelopment && local && url.protocol === 'http:'))
  )
    throw new AquaBloomAuthError(0, 'invalid_configuration');
  return url.href.replace(/\/api\/v1\/?$/, '');
}

export function createAuthRequest(root: string, fetcher: typeof fetch) {
  return async (
    path: string,
    body?: unknown,
    token?: string,
  ): Promise<unknown> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    try {
      const response = await fetcher(`${root}/auth${path}`, {
        method: body === undefined && path === '/me' ? 'GET' : 'POST',
        headers: {
          Accept: 'application/json',
          ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
        credentials: 'omit',
        cache: 'no-store',
        redirect: 'error',
        signal: controller.signal,
      });
      if (!response.ok) {
        let code =
          response.status === 401 ? 'invalid_credentials' : 'request_failed';
        // Only translate these two fixed public messages; never surface raw details.
        if (path === '/login' && response.status === 401) {
          const data: unknown = await response.json().catch(() => null);
          const detail = z.object({ detail: z.string() }).safeParse(data);
          if (
            detail.success &&
            detail.data.detail === 'Se requiere el segundo factor.'
          )
            code = 'mfa_required';
          if (
            detail.success &&
            detail.data.detail === 'Segundo factor inválido o ya utilizado.'
          )
            code = 'mfa_invalid';
        }
        throw new AquaBloomAuthError(response.status, code);
      }
      if (response.status === 204) return null;
      return await response.json();
    } catch (error) {
      if (error instanceof AquaBloomAuthError) throw error;
      throw new AquaBloomAuthError(0, 'connection_failed');
    } finally {
      clearTimeout(timer);
    }
  };
}
