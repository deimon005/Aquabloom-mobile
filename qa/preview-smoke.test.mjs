import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const execute = promisify(execFile);
const script = fileURLToPath(new URL('./preview-smoke.mjs', import.meta.url));
const healthy = [200, { status: 'ok' }];
const catalog = [200, { items: [], page: 1, page_size: 1, total: 0 }];

async function fixture(t, healthResponse, catalogResponse) {
  const requests = [];
  const server = createServer((request, response) => {
    requests.push({
      path: request.url,
      method: request.method,
      authorized: Boolean(request.headers.authorization),
    });
    const [status, payload] =
      request.url === '/api/v1/health' ? healthResponse : catalogResponse;
    response.writeHead(status, { 'Content-Type': 'application/json' });
    response.end(JSON.stringify(payload));
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(
    () =>
      new Promise((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      }),
  );
  return {
    requests,
    run: () =>
      execute(process.execPath, [
        script,
        `http://127.0.0.1:${server.address().port}/api/v1/`,
      ]),
  };
}

function parse(stdout) {
  return stdout
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line));
}

test('accepts a healthy service and an empty page without credentials', async (t) => {
  const f = await fixture(t, healthy, catalog);
  const result = await f.run();
  assert.deepEqual(parse(result.stdout), [
    { path: '/health', status: 200, service: 'ok', ok: true },
    { path: '/lakes?page=1&limit=1', status: 200, ok: true },
  ]);
  assert.deepEqual(
    f.requests.sort((a, b) => a.path.localeCompare(b.path)),
    [
      { path: '/api/v1/health', method: 'GET', authorized: false },
      {
        path: '/api/v1/lakes?page=1&limit=1',
        method: 'GET',
        authorized: false,
      },
    ],
  );
});

test('reports degraded health and a failed catalog without echoing the server body', async (t) => {
  const f = await fixture(
    t,
    [200, { status: 'degraded' }],
    [500, { detail: 'private diagnostics' }],
  );
  await assert.rejects(f.run(), (error) => {
    assert.equal(error.code, 1);
    assert.deepEqual(parse(error.stdout), [
      { path: '/health', status: 200, service: 'degraded', ok: false },
      { path: '/lakes?page=1&limit=1', status: 500, ok: false },
    ]);
    return true;
  });
});

test('flags a catalog response whose HTTP status is successful but whose shape is incompatible', async (t) => {
  const f = await fixture(t, healthy, [200, { items: null }]);
  await assert.rejects(f.run(), (error) => {
    assert.equal(error.code, 1);
    assert.deepEqual(parse(error.stdout).at(-1), {
      path: '/lakes?page=1&limit=1',
      status: 200,
      ok: false,
    });
    return true;
  });
});
