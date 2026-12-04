import { androidQa, qaApiUrl, qaAuthUrl } from '../../config/androidQa';

const fixturePassword = 'fixture-password';
const standardAccessToken = 'aquabloom-qa-token';
const standardRefreshToken = 'aquabloom-qa-refresh';
const expiringAccessToken = 'aquabloom-qa-expiring-token';
const expiringRefreshTokenPrefix = 'aquabloom-qa-expiring-refresh:';
const renewedAccessToken = 'aquabloom-qa-renewed-token';
const renewedRefreshToken = 'aquabloom-qa-renewed-refresh';

export const qaExpiringSessionEmail = 'session-expiry-qa@example.test';
export const qaExpiringSessionTtlSeconds = 20;

const lake = {
  id: '11111111-1111-4111-8111-111111111111',
  name: 'Panguipulli (prueba QA)',
  region: 'Los Ríos',
  status: 'active',
  description: 'Datos sintéticos para reproducir las pruebas Android.',
  geom: {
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
  },
  created_at: '2026-11-26T00:00:00Z',
  updated_at: '2026-11-26T00:00:00Z',
};
const account = {
  id: '33333333-3333-4333-8333-333333333333',
  aud: 'authenticated',
  role: 'authenticated',
  email: 'franco@example.test',
  app_metadata: {},
  user_metadata: {},
  created_at: '2026-11-26T00:00:00Z',
};
const expiringAccount = {
  id: '44444444-4444-4444-8444-444444444444',
  aud: 'authenticated',
  role: 'authenticated',
  email: qaExpiringSessionEmail,
  app_metadata: {},
  user_metadata: {},
  created_at: '2026-12-03T00:00:00Z',
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

async function readJsonObject(
  request: Request,
): Promise<Record<string, unknown> | null> {
  try {
    const body = await request.json();
    return typeof body === 'object' && body !== null
      ? (body as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

function parseExpiringRefreshToken(token: string): number | null {
  if (!token.startsWith(expiringRefreshTokenPrefix)) return null;
  const raw = token.slice(expiringRefreshTokenPrefix.length);
  if (!/^\d+$/.test(raw)) return null;
  const expiresAtSec = Number(raw);
  return Number.isSafeInteger(expiresAtSec) && expiresAtSec > 0
    ? expiresAtSec
    : null;
}

function isExpiringAccountAuthHeader(authorization: string | null) {
  return (
    authorization === `Bearer ${expiringAccessToken}` ||
    authorization === `Bearer ${renewedAccessToken}`
  );
}

type AndroidQaFetchOptions = {
  isEnabled?: () => boolean;
  now?: () => number;
};

export function createAndroidQaFetch(
  options: AndroidQaFetchOptions = {},
): typeof fetch {
  const isEnabled = options.isEnabled ?? (() => androidQa);
  const now = options.now ?? Date.now;
  let remainingCatalogFailures = 3;
  let expiringSessionPhase: 'initial' | 'expiring' | 'renewed' = 'initial';

  // All responses are process-local, including unexpected destinations.
  return async (input, init) => {
    if (!isEnabled()) {
      return json({ message: 'Ruta fuera de los datos de prueba.' }, 404);
    }

    const request = new Request(input, init);
    const url = new URL(request.url);

    if (url.origin === qaAuthUrl) {
      if (request.method === 'POST' && url.pathname === '/auth/v1/token') {
        const grant = url.searchParams.get('grant_type');
        if (grant === 'password') {
          const credentials = await readJsonObject(request);
          const email =
            typeof credentials?.email === 'string' ? credentials.email : '';
          const password =
            typeof credentials?.password === 'string'
              ? credentials.password
              : '';

          if (password !== fixturePassword) {
            return json(
              { message: 'Credenciales de prueba incorrectas.' },
              400,
            );
          }

          if (email === account.email) {
            return json({
              access_token: standardAccessToken,
              refresh_token: standardRefreshToken,
              token_type: 'bearer',
              expires_in: 3600,
              user: account,
            });
          }

          if (email === expiringAccount.email) {
            if (expiringSessionPhase === 'renewed') {
              return json({
                access_token: renewedAccessToken,
                refresh_token: renewedRefreshToken,
                token_type: 'bearer',
                expires_in: 3600,
                user: expiringAccount,
              });
            }

            const expiresAtSec =
              Math.ceil(now() / 1000) + qaExpiringSessionTtlSeconds;
            expiringSessionPhase = 'expiring';
            return json({
              access_token: expiringAccessToken,
              refresh_token: `${expiringRefreshTokenPrefix}${expiresAtSec}`,
              token_type: 'bearer',
              expires_in: qaExpiringSessionTtlSeconds,
              expires_at: expiresAtSec,
              user: expiringAccount,
            });
          }

          return json({ message: 'Credenciales de prueba incorrectas.' }, 400);
        }

        if (grant === 'refresh_token') {
          const payload = await readJsonObject(request);
          const refreshToken =
            typeof payload?.refresh_token === 'string'
              ? payload.refresh_token
              : '';

          if (refreshToken === standardRefreshToken) {
            return json({
              access_token: standardAccessToken,
              refresh_token: standardRefreshToken,
              token_type: 'bearer',
              expires_in: 3600,
              user: account,
            });
          }

          if (refreshToken === renewedRefreshToken) {
            return json({
              access_token: renewedAccessToken,
              refresh_token: renewedRefreshToken,
              token_type: 'bearer',
              expires_in: 3600,
              user: expiringAccount,
            });
          }

          const expiresAtSec = parseExpiringRefreshToken(refreshToken);
          if (expiresAtSec !== null) {
            const nowMs = now();
            // Supabase JS refreshes proactively within its 90s EXPIRY_MARGIN_MS
            // and caches proactive failures for 60s without clearing a valid
            // token. Keep the fixed expires_at until real expiry, then reject
            // deterministically so the client clears SecureStore immediately.
            if (nowMs < expiresAtSec * 1000) {
              const remainingSeconds = Math.max(
                1,
                Math.ceil((expiresAtSec * 1000 - nowMs) / 1000),
              );
              return json({
                access_token: expiringAccessToken,
                refresh_token: refreshToken,
                token_type: 'bearer',
                expires_in: remainingSeconds,
                expires_at: expiresAtSec,
                user: expiringAccount,
              });
            }

            expiringSessionPhase = 'renewed';
            return json(
              {
                code: 'refresh_token_not_found',
                error_code: 'refresh_token_not_found',
                error: 'invalid_grant',
                error_description:
                  'Invalid Refresh Token: Refresh Token Expired',
                msg: 'Invalid Refresh Token: Refresh Token Expired',
              },
              400,
            );
          }

          return json(
            {
              code: 'refresh_token_not_found',
              error_code: 'refresh_token_not_found',
              error: 'invalid_grant',
              error_description: 'Refresh token de prueba inválido.',
              msg: 'Refresh token de prueba inválido.',
            },
            400,
          );
        }

        return json({ message: 'Grant de prueba desconocido.' }, 400);
      }

      if (request.method === 'GET' && url.pathname === '/auth/v1/user') {
        const current = isExpiringAccountAuthHeader(
          request.headers.get('authorization'),
        )
          ? expiringAccount
          : account;
        return json(current);
      }

      if (request.method === 'POST' && url.pathname === '/auth/v1/logout') {
        if (isExpiringAccountAuthHeader(request.headers.get('authorization'))) {
          expiringSessionPhase = 'initial';
        }
        return new Response(null, { status: 204 });
      }
    }

    if (url.origin === qaApiUrl && request.method === 'GET') {
      if (url.pathname === '/health') return json({ status: 'ok' });
      if (url.pathname === '/lakes') {
        if (remainingCatalogFailures > 0) {
          remainingCatalogFailures--;
          return json({ message: 'Fallo transitorio de prueba.' }, 503);
        }
        return json({ items: [lake], page: 1, page_size: 20, total: 1 });
      }
      if (url.pathname === `/lakes/${lake.id}`) return json(lake);
      if (url.pathname === `/lakes/${lake.id}/stations`) return json([]);
    }

    return json({ message: 'Ruta fuera de los datos de prueba.' }, 404);
  };
}

export const androidQaFetch: typeof fetch = createAndroidQaFetch();
