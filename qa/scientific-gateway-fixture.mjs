import http from 'node:http';
import { pathToFileURL } from 'node:url';

export const QA_LAKE_A_ID = '11111111-1111-4111-8111-111111111111';
export const QA_LAKE_B_ID = '22222222-2222-4222-8222-222222222222';
export const QA_ESTIMATE_A1_ID = '55555555-5555-4555-8555-555555555501';
export const QA_ESTIMATE_A1_SAT_ID = '55555555-5555-4555-8555-555555555502';
export const QA_ESTIMATE_A2_ID = '55555555-5555-4555-8555-555555555503';
export const QA_ESTIMATE_B1_ID = '55555555-5555-4555-8555-555555555504';

const QA_PASSWORD = 'fixture-password';

const ACCOUNTS = {
  'qa-account-a@example.test': {
    label: 'account-a',
    user: {
      id: 'aaaa1111-1111-4111-8111-111111111111',
      email: 'qa-account-a@example.test',
      app_metadata: {},
      user_metadata: { qa_fixture: true },
    },
    accessToken: 'qa-synth-access-account-a',
    refreshToken: 'qa-synth-refresh-account-a',
  },
  'qa-account-b@example.test': {
    label: 'account-b',
    user: {
      id: 'bbbb2222-2222-4222-8222-222222222222',
      email: 'qa-account-b@example.test',
      app_metadata: {},
      user_metadata: { qa_fixture: true },
    },
    accessToken: 'qa-synth-access-account-b',
    refreshToken: 'qa-synth-refresh-account-b',
  },
};

const LAKES = [
  {
    id: QA_LAKE_A_ID,
    name: 'Lago Panguipulli (QA sintético)',
    region: 'Los Ríos',
    status: 'active',
    description:
      'Fixture sintético local para QA nativo Android (AQU-338/339/340).',
    stations_count: 0,
    geom: {},
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-04T00:00:00Z',
  },
  {
    id: QA_LAKE_B_ID,
    name: 'Lago Ranco (QA sintético)',
    region: 'Los Ríos',
    status: 'active',
    description:
      'Segundo lago sintético para validar aislamiento por lago (AQU-338).',
    stations_count: 0,
    geom: {},
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-04T00:00:00Z',
  },
];

function sendJson(res, status, body) {
  const payload = body === undefined ? '' : JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(payload);
}

async function readJsonBody(req) {
  req.setEncoding('utf8');
  let raw = '';
  for await (const chunk of req) raw += chunk;
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function accountByAccessToken(authHeader) {
  if (typeof authHeader !== 'string' || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  return (
    Object.values(ACCOUNTS).find((entry) => entry.accessToken === token) ?? null
  );
}

function accountByRefreshToken(refreshToken) {
  if (typeof refreshToken !== 'string') return null;
  return (
    Object.values(ACCOUNTS).find(
      (entry) => entry.refreshToken === refreshToken,
    ) ?? null
  );
}

function buildEstimateResponse(accountLabel, lakeId, includeSatellite, state) {
  const warning =
    'Fixture sintético QA local (AQU-338/339/340); no corresponde a datos ambientales reales.';

  if (accountLabel === 'account-a' && lakeId === QA_LAKE_A_ID) {
    if (includeSatellite) {
      return {
        items: [
          {
            id: QA_ESTIMATE_A1_SAT_ID,
            lake_id: QA_LAKE_A_ID,
            point_id: 'P-QA-A1-SAT',
            latitude: -39.64,
            longitude: -72.33,
            value: state.accountALakeASatelliteValue,
            unit: 'mg/m³',
            variable: 'chlorophyll-a',
            observed_at: '2026-12-04T01:30:00Z',
            status: 'experimental',
            scene_id: 'scene-qa-a1-sat',
            model_id: 'model-qa-sat',
            model_version: '1.0-qa',
            dataset_id: 'dataset-qa-sat',
            dataset_version: '2026.12',
            source: 'satellite_acquisition',
            processing_version: 'qa-proc-1',
            warnings: [warning],
          },
        ],
        model_status: 'experimental',
        scope: 'historical_and_satellite_points',
      };
    }
    return {
      items: [
        {
          id: QA_ESTIMATE_A1_ID,
          lake_id: QA_LAKE_A_ID,
          point_id: 'P-QA-A1',
          latitude: -39.643,
          longitude: -72.331,
          value: state.accountALakeAValue,
          unit: 'mg/m³',
          variable: 'chlorophyll-a',
          observed_at: '2026-12-04T01:00:00Z',
          status: 'experimental',
          scene_id: `scene-qa-a1-v${state.accountALakeAValue}`,
          model_id: 'model-qa-hist',
          model_version: '1.0-qa',
          dataset_id: 'dataset-qa-hist',
          dataset_version: '2026.12',
          warnings: [warning],
        },
      ],
      model_status: 'experimental',
      scope: 'historical_dataset_points',
    };
  }

  if (accountLabel === 'account-a' && lakeId === QA_LAKE_B_ID) {
    return {
      items: [
        {
          id: QA_ESTIMATE_A2_ID,
          lake_id: QA_LAKE_B_ID,
          point_id: 'P-QA-A2',
          latitude: -40.23,
          longitude: -72.39,
          value: state.accountALakeBValue,
          unit: 'mg/m³',
          variable: 'chlorophyll-a',
          observed_at: '2026-12-04T01:10:00Z',
          status: 'experimental',
          scene_id: 'scene-qa-a2',
          model_id: 'model-qa-hist',
          model_version: '1.0-qa',
          dataset_id: 'dataset-qa-hist',
          dataset_version: '2026.12',
          warnings: [warning],
        },
      ],
      model_status: 'experimental',
      scope: includeSatellite
        ? 'historical_and_satellite_points'
        : 'historical_dataset_points',
    };
  }

  if (accountLabel === 'account-b' && lakeId === QA_LAKE_A_ID) {
    return {
      items: [
        {
          id: QA_ESTIMATE_B1_ID,
          lake_id: QA_LAKE_A_ID,
          point_id: 'P-QA-B1',
          latitude: -39.65,
          longitude: -72.32,
          value: state.accountBLakeAValue,
          unit: 'mg/m³',
          variable: 'chlorophyll-a',
          observed_at: '2026-12-04T01:20:00Z',
          status: 'experimental',
          scene_id: 'scene-qa-b1',
          model_id: 'model-qa-hist',
          model_version: '1.0-qa',
          dataset_id: 'dataset-qa-hist',
          dataset_version: '2026.12',
          warnings: [warning],
        },
      ],
      model_status: 'experimental',
      scope: includeSatellite
        ? 'historical_and_satellite_points'
        : 'historical_dataset_points',
    };
  }

  return {
    items: [],
    model_status: 'experimental',
    scope: includeSatellite
      ? 'historical_and_satellite_points'
      : 'historical_dataset_points',
  };
}

export function createScientificGatewayServer() {
  const state = {
    accountALakeAValue: 12.4,
    accountALakeASatelliteValue: 18.9,
    accountALakeBValue: 9.1,
    accountBLakeAValue: 7.5,
    loginExpiresInA: 3600,
    rejectRefreshForA: false,
    forcedEstimatesStatus: null,
    forcedEstimatesOnce: true,
  };
  const requestLog = [];

  function record(entry) {
    requestLog.push({
      atUtc: new Date().toISOString(),
      ...entry,
    });
  }

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', 'http://127.0.0.1');
    const method = req.method ?? 'GET';

    // Host-only QA control & audit inspection routes (never called by the mobile app).
    if (url.pathname === '/__qa/state' && method === 'GET') {
      return sendJson(res, 200, {
        syntheticFixture: true,
        state: { ...state },
        requestLog,
      });
    }

    if (url.pathname === '/__qa/control' && method === 'POST') {
      const patch = await readJsonBody(req);
      if (!patch || typeof patch !== 'object') {
        return sendJson(res, 400, { error: 'invalid_json' });
      }
      if (typeof patch.accountALakeAValue === 'number') {
        state.accountALakeAValue = patch.accountALakeAValue;
      }
      if (typeof patch.accountALakeASatelliteValue === 'number') {
        state.accountALakeASatelliteValue = patch.accountALakeASatelliteValue;
      }
      if (typeof patch.accountALakeBValue === 'number') {
        state.accountALakeBValue = patch.accountALakeBValue;
      }
      if (typeof patch.accountBLakeAValue === 'number') {
        state.accountBLakeAValue = patch.accountBLakeAValue;
      }
      if (typeof patch.loginExpiresInA === 'number') {
        state.loginExpiresInA = patch.loginExpiresInA;
      }
      if (typeof patch.rejectRefreshForA === 'boolean') {
        state.rejectRefreshForA = patch.rejectRefreshForA;
      }
      if (
        patch.forcedEstimatesStatus === null ||
        patch.forcedEstimatesStatus === 401 ||
        patch.forcedEstimatesStatus === 403
      ) {
        state.forcedEstimatesStatus = patch.forcedEstimatesStatus;
      }
      if (typeof patch.forcedEstimatesOnce === 'boolean') {
        state.forcedEstimatesOnce = patch.forcedEstimatesOnce;
      }
      if (patch.resetLog === true) {
        requestLog.length = 0;
      }
      return sendJson(res, 200, { ok: true, state: { ...state } });
    }

    // Gateway Auth endpoints (/auth/*)
    if (method === 'POST' && url.pathname === '/auth/login') {
      const body = await readJsonBody(req);
      const email =
        typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
      const password = typeof body?.password === 'string' ? body.password : '';
      const account = ACCOUNTS[email];
      if (!account || password !== QA_PASSWORD) {
        record({
          method,
          path: url.pathname,
          account: 'rejected',
          status: 401,
        });
        return sendJson(res, 401, {
          code: 'invalid_credentials',
          message: 'Credenciales sintéticas inválidas.',
        });
      }
      const expiresIn =
        account.label === 'account-a' ? state.loginExpiresInA : 3600;
      record({
        method,
        path: url.pathname,
        account: account.label,
        status: 200,
        expiresIn,
      });
      return sendJson(res, 200, {
        access_token: account.accessToken,
        refresh_token: account.refreshToken,
        token_type: 'bearer',
        expires_in: expiresIn,
        user: account.user,
      });
    }

    if (method === 'POST' && url.pathname === '/auth/refresh') {
      const body = await readJsonBody(req);
      const account = accountByRefreshToken(body?.refresh_token);
      if (!account) {
        record({
          method,
          path: url.pathname,
          account: 'unknown',
          status: 401,
        });
        return sendJson(res, 401, {
          code: 'invalid_refresh_token',
          message: 'Refresh token sintético desconocido.',
        });
      }
      if (account.label === 'account-a' && state.rejectRefreshForA) {
        record({
          method,
          path: url.pathname,
          account: account.label,
          status: 401,
          injected: 'refresh_revoked',
        });
        return sendJson(res, 401, {
          code: 'invalid_refresh_token',
          message: 'Refresh token revocado en fixture QA.',
        });
      }
      const expiresIn =
        account.label === 'account-a' ? state.loginExpiresInA : 3600;
      record({
        method,
        path: url.pathname,
        account: account.label,
        status: 200,
      });
      return sendJson(res, 200, {
        access_token: account.accessToken,
        refresh_token: account.refreshToken,
        token_type: 'bearer',
        expires_in: expiresIn,
        user: account.user,
      });
    }

    if (method === 'POST' && url.pathname === '/auth/logout') {
      const account = accountByAccessToken(req.headers.authorization);
      record({
        method,
        path: url.pathname,
        account: account?.label ?? 'anonymous',
        status: 204,
      });
      res.writeHead(204);
      res.end();
      return;
    }

    // Public catalog endpoints (/api/v1/*)
    if (method === 'GET' && url.pathname === '/api/v1/health') {
      record({
        method,
        path: url.pathname,
        account: 'public',
        status: 200,
      });
      return sendJson(res, 200, {
        status: 'ok',
        service: 'AquaBloom Synthetic QA Gateway',
        syntheticFixture: true,
      });
    }

    if (method === 'GET' && url.pathname === '/api/v1/lakes') {
      const text = (url.searchParams.get('text') ?? '').trim().toLowerCase();
      const items = text
        ? LAKES.filter((lake) => lake.name.toLowerCase().includes(text))
        : LAKES;
      record({
        method,
        path: url.pathname + url.search,
        account: 'public',
        status: 200,
      });
      return sendJson(res, 200, {
        items,
        page: 1,
        page_size: 20,
        total: items.length,
      });
    }

    const detailMatch = /^\/api\/v1\/lakes\/([0-9a-f-]+)$/i.exec(url.pathname);
    if (method === 'GET' && detailMatch) {
      const lake = LAKES.find(
        (item) => item.id === detailMatch[1].toLowerCase(),
      );
      const status = lake ? 200 : 404;
      record({
        method,
        path: url.pathname,
        account: 'public',
        status,
      });
      return lake
        ? sendJson(res, 200, lake)
        : sendJson(res, 404, { message: 'Lago sintético no encontrado.' });
    }

    const stationsMatch = /^\/api\/v1\/lakes\/([0-9a-f-]+)\/stations$/i.exec(
      url.pathname,
    );
    if (method === 'GET' && stationsMatch) {
      record({
        method,
        path: url.pathname,
        account: 'public',
        status: 200,
      });
      return sendJson(res, 200, []);
    }

    // Protected scientific estimates endpoint
    const estimatesMatch = /^\/api\/v1\/lakes\/([0-9a-f-]+)\/estimates$/i.exec(
      url.pathname,
    );
    if (method === 'GET' && estimatesMatch) {
      const lakeId = estimatesMatch[1].toLowerCase();
      const includeSatellite =
        url.searchParams.get('include_satellite') === 'true';
      const account = accountByAccessToken(req.headers.authorization);

      if (!account) {
        record({
          method,
          path: url.pathname + url.search,
          account: 'anonymous',
          lakeId,
          includeSatellite,
          status: 401,
        });
        return sendJson(res, 401, {
          error: 'unauthorized',
          detail: 'private SQL detail anonymous-401-must-not-leak',
        });
      }

      if (state.forcedEstimatesStatus !== null) {
        const status = state.forcedEstimatesStatus;
        if (state.forcedEstimatesOnce) {
          state.forcedEstimatesStatus = null;
        }
        record({
          method,
          path: url.pathname + url.search,
          account: account.label,
          lakeId,
          includeSatellite,
          status,
          injected: `forced_${status}`,
        });
        return sendJson(res, status, {
          error: status === 401 ? 'unauthorized' : 'forbidden',
          detail: `private SQL detail synthetic-${status}-must-not-leak`,
        });
      }

      const payload = buildEstimateResponse(
        account.label,
        lakeId,
        includeSatellite,
        state,
      );
      record({
        method,
        path: url.pathname + url.search,
        account: account.label,
        lakeId,
        includeSatellite,
        status: 200,
        returnedValue: payload.items[0]?.value ?? null,
      });
      return sendJson(res, 200, payload);
    }

    record({
      method,
      path: url.pathname + url.search,
      account: 'unmatched',
      status: 404,
    });
    return sendJson(res, 404, {
      message: 'Ruta fuera del fixture sintético QA.',
    });
  });

  return server;
}

const isCli =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isCli) {
  const portArgIndex = process.argv.indexOf('--port');
  const port =
    portArgIndex >= 0 && process.argv[portArgIndex + 1]
      ? Number(process.argv[portArgIndex + 1])
      : Number(process.env.QA_GATEWAY_PORT ?? 18080);

  const server = createScientificGatewayServer();
  server.listen(port, '127.0.0.1', () => {
    console.log(
      JSON.stringify({
        ready: true,
        syntheticFixture: true,
        origin: `http://127.0.0.1:${port}`,
        apiUrl: `http://127.0.0.1:${port}/api/v1`,
      }),
    );
  });
}
