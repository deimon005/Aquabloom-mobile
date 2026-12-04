import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const scriptPath = fileURLToPath(
  new URL('./verify-catalog-map.mjs', import.meta.url),
);
const repoRoot = fileURLToPath(new URL('../', import.meta.url));
const panguipulliId = '55555555-5555-4555-8555-555555555555';
const panguipulliSummary = {
  id: panguipulliId,
  name: 'Lago Panguipulli',
  region: 'Los Ríos',
  status: 'active',
  description: 'Fixture sintético local de verificación.',
  stations_count: 1,
};
const panguipulliList = {
  items: [panguipulliSummary],
  page: 1,
  page_size: 20,
  total: 1,
};
const panguipulliDetail = {
  ...panguipulliSummary,
  geom: {
    type: 'Polygon',
    coordinates: [
      [
        [-72.15, -39.75],
        [-72.08, -39.75],
        [-72.08, -39.68],
        [-72.15, -39.68],
        [-72.15, -39.75],
      ],
    ],
  },
  created_at: '2026-10-01T00:00:00Z',
  updated_at: '2026-10-01T00:00:00Z',
};

function runCli(args = [], env = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [scriptPath, ...args], {
      cwd: repoRoot,
      env: { ...process.env, AQUABLOOM_GATEWAY_URL: '', ...env },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stdout = '';
    let stderr = '';
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error('Tiempo agotado ejecutando verify-catalog-map.mjs'));
    }, 30_000);
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', (chunk) => {
      stdout += chunk;
    });
    child.stderr.on('data', (chunk) => {
      stderr += chunk;
    });
    child.on('error', (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.on('close', (status) => {
      clearTimeout(timer);
      const lines = stdout
        .trim()
        .split(/\r?\n/)
        .filter(Boolean)
        .map((line) => JSON.parse(line));
      resolve({ status, stderr, lines });
    });
  });
}

async function withMockGateway(t, handler) {
  const server = createServer(handler);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const address = server.address();
  return `http://127.0.0.1:${address.port}/api/v1`;
}

test('modo --synthetic-fixture valida el pipeline móvil y etiqueta los datos como sintéticos', async () => {
  const result = await runCli(['--synthetic-fixture']);
  assert.equal(result.status, 0, result.stderr);
  assert.ok(
    result.lines.every((entry) => entry.source === 'synthetic-fixture'),
  );
  assert.equal(result.lines[0].check, 'alcance sintético');
  const mapCheck = result.lines.find((entry) =>
    entry.check.includes('MapLibre'),
  );
  assert.deepEqual(mapCheck.detail.bounds, [-72.15, -39.75, -72.08, -39.68]);
});

test('rechaza AQUABLOOM_GATEWAY_URL ausente, HTTP remoto, con credenciales o sin /api/v1', async () => {
  for (const invalidUrl of [
    '',
    'http://api.aquabloomsur.cl/api/v1',
    'https://user:pass@api.aquabloomsur.cl/api/v1',
    'https://api.aquabloomsur.cl/api/v1?foo=bar',
    'https://api.aquabloomsur.cl',
  ]) {
    const result = await runCli([], { AQUABLOOM_GATEWAY_URL: invalidUrl });
    assert.equal(result.status, 2, `URL esperada rechazada: ${invalidUrl}`);
  }
});

test('valida listado, detalle y polígono de Panguipulli contra un Gateway HTTP local sintético', async (t) => {
  const seenPaths = [];
  const gatewayUrl = await withMockGateway(t, (req, res) => {
    seenPaths.push(req.url);
    res.setHeader('Content-Type', 'application/json');
    if (req.url === '/api/v1/lakes?text=Panguipulli&page=1&limit=20') {
      res.end(JSON.stringify(panguipulliList));
      return;
    }
    if (req.url === `/api/v1/lakes/${panguipulliId}`) {
      res.end(JSON.stringify(panguipulliDetail));
      return;
    }
    res.statusCode = 404;
    res.end(JSON.stringify({ detail: 'not found' }));
  });

  const result = await runCli([], { AQUABLOOM_GATEWAY_URL: gatewayUrl });
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(seenPaths, [
    '/api/v1/lakes?text=Panguipulli&page=1&limit=20',
    `/api/v1/lakes/${panguipulliId}`,
  ]);
  assert.ok(result.lines.every((entry) => entry.state === 'ok'));
  const mapCheck = result.lines.find((entry) =>
    entry.check.includes('MapLibre'),
  );
  assert.equal(mapCheck.detail.geometryType, 'Polygon');
  assert.equal(mapCheck.detail.vertexCount, 5);
  assert.deepEqual(mapCheck.detail.bounds, [-72.15, -39.75, -72.08, -39.68]);
});

test('reporta bloqueo explícito cuando el Gateway devuelve HTTP 500 en el listado', async (t) => {
  const gatewayUrl = await withMockGateway(t, (_req, res) => {
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ detail: 'database unavailable' }));
  });

  const result = await runCli([], { AQUABLOOM_GATEWAY_URL: gatewayUrl });
  assert.equal(result.status, 1);
  assert.equal(result.lines[0].state, 'failed');
  assert.equal(result.lines[0].detail, 'HTTP 500');
  assert.equal(result.lines[1].state, 'blocked');
  assert.equal(result.lines[2].state, 'blocked');
});

test('reporta bloqueo explícito cuando el catálogo responde 200 sin Panguipulli', async (t) => {
  const gatewayUrl = await withMockGateway(t, (_req, res) => {
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ items: [], page: 1, page_size: 20, total: 0 }));
  });

  const result = await runCli([], { AQUABLOOM_GATEWAY_URL: gatewayUrl });
  assert.equal(result.status, 1);
  assert.equal(result.lines[0].state, 'blocked');
  assert.equal(result.lines[1].state, 'blocked');
  assert.equal(result.lines[2].state, 'blocked');
});

test('falla cuando el detalle devuelve un UUID distinto al del listado', async (t) => {
  const gatewayUrl = await withMockGateway(t, (req, res) => {
    res.setHeader('Content-Type', 'application/json');
    if (req.url.startsWith('/api/v1/lakes?')) {
      res.end(JSON.stringify(panguipulliList));
      return;
    }
    res.end(
      JSON.stringify({
        ...panguipulliDetail,
        id: '99999999-9999-4999-8999-999999999999',
      }),
    );
  });

  const result = await runCli([], { AQUABLOOM_GATEWAY_URL: gatewayUrl });
  assert.equal(result.status, 1);
  assert.equal(result.lines[0].state, 'ok');
  assert.equal(result.lines[1].state, 'failed');
  assert.match(result.lines[1].detail, /otro lago/);
  assert.equal(result.lines[2].state, 'blocked');
});

test('falla cuando la geometría publicada no es un polígono cerrado válido para MapLibre', async (t) => {
  const gatewayUrl = await withMockGateway(t, (req, res) => {
    res.setHeader('Content-Type', 'application/json');
    if (req.url.startsWith('/api/v1/lakes?')) {
      res.end(JSON.stringify(panguipulliList));
      return;
    }
    res.end(
      JSON.stringify({
        ...panguipulliDetail,
        geom: {
          type: 'Polygon',
          coordinates: [
            [
              [-72.15, -39.75],
              [-72.08, -39.75],
              [-72.08, -39.68],
              [-72.15, -39.68],
            ],
          ],
        },
      }),
    );
  });

  const result = await runCli([], { AQUABLOOM_GATEWAY_URL: gatewayUrl });
  assert.equal(result.status, 1);
  assert.equal(result.lines[0].state, 'ok');
  assert.equal(result.lines[1].state, 'ok');
  assert.equal(result.lines[2].state, 'failed');
  assert.match(result.lines[2].detail, /no es un GeoJSON Polygon/);
});
