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
const {
  listFieldLakes,
} = require('../src/application/lakes/listFieldLakes.ts');
const { isEvaluationLake } = require('../src/domain/lakes/catalogOrigin.ts');
const base =
  process.env.EXPO_PUBLIC_API_URL || 'https://api-aquabloom.inf.uct.cl/api/v1';
const url = new URL(base);
assert.equal(url.protocol, 'https:');
assert.ok(!url.username && !url.password && !url.search && !url.hash);
const request = createHttpClient(base);
const health = await request('/health');
assert.equal(health.status, 'ok');
assert.equal(health.database.status, 'ok');
const published = await fetchLakes(
  { page: 1, page_size: 100 },
  undefined,
  request,
);
const lakes = await listFieldLakes(
  (filters, signal) => fetchLakes(filters, signal, request),
  { page: 1, page_size: 20 },
);
assert.equal(lakes.page, 1);
assert.equal(lakes.page_size, 20);
assert.ok(lakes.total >= lakes.items.length);
assert.ok(lakes.items.every((lake) => !isEvaluationLake(lake)));
const pilot = lakes.items.find((lake) => lake.name === 'Lago Panguipulli');
assert.ok(pilot, 'Falta el lago real del piloto.');
const stations = await request(`/lakes/${pilot.id}/stations`);
assert.ok(stations.length > 0);
await assert.rejects(
  request(`/lakes/${pilot.id}/estimates`),
  (error) => error.status === 401,
);
console.log(
  JSON.stringify({
    base,
    health: 'ok',
    database: 'ok',
    lakeCount: lakes.total,
    publishedLakeCount: published.total,
    excludedEvaluationCount: published.total - lakes.total,
    pilot: pilot.name,
    pilotStations: stations.length,
    scientificAnonymousAccess: 'rejected-401',
    pageSize: lakes.page_size,
  }),
);
