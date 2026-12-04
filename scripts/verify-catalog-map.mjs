import { registerHooks } from 'node:module';

// Import the exact mobile schemas, filter serializer, and MapLibre geometry checks.
const extensionlessTypescript = registerHooks({
  resolve(specifier, context, nextResolve) {
    try {
      return nextResolve(specifier, context);
    } catch (error) {
      if (error.code !== 'ERR_MODULE_NOT_FOUND' || !specifier.startsWith('.')) {
        throw error;
      }
      return nextResolve(specifier + '.ts', context);
    }
  },
});

const { normalizeLakeFilters, serializeLakeFilters } =
  await import('../src/features/lakes/application/lakeFilters.ts');
const {
  selectUniqueLakeFromCatalog,
  verifyLakePolygonForMapLibre,
  verifyPublishedCatalogForLake,
} = await import('../src/features/map/catalogMapVerification.ts');
extensionlessTypescript.deregister();

const syntheticPanguipulliId = '55555555-5555-4555-8555-555555555555';
const syntheticPanguipulliList = {
  items: [
    {
      id: syntheticPanguipulliId,
      name: 'Lago Panguipulli',
      region: 'Los Ríos',
      status: 'active',
      description:
        'Fixture sintético preliminar del piloto Panguipulli (no proviene del Gateway real).',
      stations_count: 0,
    },
  ],
  page: 1,
  page_size: 20,
  total: 1,
};
const syntheticPanguipulliDetail = {
  ...syntheticPanguipulliList.items[0],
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

const useSyntheticFixture = process.argv.includes('--synthetic-fixture');
const source = useSyntheticFixture ? 'synthetic-fixture' : 'gateway';

let incomplete = false;
function report(check, state, detail) {
  console.log(JSON.stringify({ check, source, state, detail }));
  if (state !== 'ok') incomplete = true;
}

if (useSyntheticFixture) {
  report(
    'alcance sintético',
    'ok',
    'Ejecución con fixture sintético local; no acredita el Gateway real ni un APK Android.',
  );
  const { summary } = selectUniqueLakeFromCatalog(syntheticPanguipulliList);
  report('catálogo Panguipulli (AQU-322)', 'ok', {
    id: summary.id,
    name: summary.name,
    region: summary.region,
  });
  const { detail } = verifyPublishedCatalogForLake(
    syntheticPanguipulliList,
    syntheticPanguipulliDetail,
  );
  report('detalle Panguipulli (AQU-322)', 'ok', {
    id: detail.id,
    name: detail.name,
    region: detail.region,
    status: detail.status,
  });
  const mapResult = verifyLakePolygonForMapLibre(detail);
  report('polígono y encuadre MapLibre (AQU-323)', 'ok', {
    geometryType: mapResult.geometryType,
    ringCount: mapResult.ringCount,
    vertexCount: mapResult.vertexCount,
    bounds: mapResult.bounds,
    cameraPadding: mapResult.cameraPadding,
    cameraDurationMs: mapResult.cameraDurationMs,
  });
  process.exit(0);
}

const rawGatewayUrl = process.env.AQUABLOOM_GATEWAY_URL?.trim() ?? '';
const gateway = URL.parse(rawGatewayUrl);
const loopback =
  gateway && ['localhost', '127.0.0.1', '[::1]'].includes(gateway.hostname);
if (
  !gateway ||
  (gateway.protocol !== 'https:' &&
    !(loopback && gateway.protocol === 'http:')) ||
  gateway.username ||
  gateway.password ||
  gateway.search ||
  gateway.hash ||
  !gateway.pathname.replace(/\/$/, '').endsWith('/api/v1')
) {
  console.error(
    'Configura AQUABLOOM_GATEWAY_URL con una URL HTTPS terminada en /api/v1 (o HTTP en loopback para pruebas locales).',
  );
  process.exit(2);
}

const base = gateway.href.replace(/\/$/, '');

async function fetchJson(url) {
  const response = await fetch(url, {
    headers: { Accept: 'application/json' },
    redirect: 'error',
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) {
    const error = new Error(`HTTP ${response.status}`);
    error.httpStatus = response.status;
    throw error;
  }
  return response.json();
}

function classifyFailure(error) {
  if (typeof error?.httpStatus === 'number') return `HTTP ${error.httpStatus}`;
  if (error?.name === 'TimeoutError') return 'tiempo agotado';
  const code = error?.cause?.code;
  if (typeof code === 'string' && code) return `error de red (${code})`;
  return error instanceof Error ? error.message : 'respuesta inválida';
}

const listQuery = serializeLakeFilters(
  normalizeLakeFilters({ search: 'Panguipulli', page: 1, page_size: 20 }),
);

let rawList = null;
let summary = null;
try {
  rawList = await fetchJson(`${base}/lakes?${listQuery}`);
  const selected = selectUniqueLakeFromCatalog(rawList);
  summary = selected.summary;
  report('catálogo Panguipulli (AQU-322)', 'ok', {
    id: summary.id,
    name: summary.name,
    region: summary.region,
    total: selected.list.total,
  });
} catch (error) {
  const message = classifyFailure(error);
  const isCatalogAbsence =
    message.includes('No se encontró el lago esperado') ||
    message.includes('coincidencias ambiguas');
  report(
    'catálogo Panguipulli (AQU-322)',
    isCatalogAbsence ? 'blocked' : 'failed',
    message,
  );
}

let detail = null;
if (rawList && summary) {
  try {
    const rawDetail = await fetchJson(`${base}/lakes/${summary.id}`);
    const verified = verifyPublishedCatalogForLake(rawList, rawDetail);
    detail = verified.detail;
    report('detalle Panguipulli (AQU-322)', 'ok', {
      id: detail.id,
      name: detail.name,
      region: detail.region,
      status: detail.status,
    });
  } catch (error) {
    report('detalle Panguipulli (AQU-322)', 'failed', classifyFailure(error));
  }
} else {
  report(
    'detalle Panguipulli (AQU-322)',
    'blocked',
    'Se requiere un UUID único de Panguipulli desde el listado del catálogo.',
  );
}

if (detail) {
  try {
    const mapResult = verifyLakePolygonForMapLibre(detail);
    report('polígono y encuadre MapLibre (AQU-323)', 'ok', {
      geometryType: mapResult.geometryType,
      ringCount: mapResult.ringCount,
      vertexCount: mapResult.vertexCount,
      bounds: mapResult.bounds,
      cameraPadding: mapResult.cameraPadding,
      cameraDurationMs: mapResult.cameraDurationMs,
    });
  } catch (error) {
    report(
      'polígono y encuadre MapLibre (AQU-323)',
      'failed',
      classifyFailure(error),
    );
  }
} else {
  report(
    'polígono y encuadre MapLibre (AQU-323)',
    'blocked',
    'Se requiere el detalle publicado de Panguipulli con geometría geom.',
  );
}

process.exitCode = incomplete ? 1 : 0;
