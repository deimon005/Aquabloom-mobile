// Public, read-only integration check. No account credentials are needed.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

// Exercise the app's actual adapters and Zod contracts without Expo's native
// runtime. The temporary loader is confined to this verification process.
const require = createRequire(import.meta.url);
require.extensions['.ts'] = (module, filename) => {
  const result = ts.transpileModule(readFileSync(filename, 'utf8'), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
    fileName: filename,
  });
  module._compile(result.outputText, filename);
};
const { createHttpClient } = require('../src/infrastructure/shared/http.ts');
const { fetchLakes } = require('../src/infrastructure/lakes/lakesApi.ts');
const base =
  process.env.EXPO_PUBLIC_API_URL || 'https://api-aquabloom.inf.uct.cl/api/v1';
const url = new URL(base);
assert.equal(url.protocol, 'https:');
assert.ok(!url.username && !url.password && !url.search && !url.hash);
const request = createHttpClient(base);
const health = await request('/health');
assert.equal(health.status, 'ok');
assert.equal(health.database.status, 'ok');
const lakes = await fetchLakes({ page: 1, page_size: 20 }, undefined, request);
assert.equal(lakes.page, 1);
assert.equal(lakes.page_size, 20);
assert.ok(lakes.total >= lakes.items.length);
console.log(
  JSON.stringify({
    base,
    health: 'ok',
    database: 'ok',
    lakeCount: lakes.total,
    pageSize: lakes.page_size,
  }),
);
