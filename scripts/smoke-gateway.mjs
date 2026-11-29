import { isDeepStrictEqual } from 'node:util';
import { registerHooks } from 'node:module';

// Run the same schemas and geometry functions as the mobile app with Node.
const extensionlessTypescript = registerHooks({
  resolve(specifier, context, nextResolve) {
    try {
      return nextResolve(specifier, context);
    } catch (error) {
      if (error.code !== 'ERR_MODULE_NOT_FOUND' || !specifier.startsWith('.'))
        throw error;
      return nextResolve(specifier + '.ts', context);
    }
  },
});
const { lakeListSchema, lakeDetailSchema } =
  await import('../src/features/lakes/data/dto/catalogSchemas.ts');
const { lakeFeature, lakeBounds } =
  await import('../src/features/map/domain/geometry.ts');
const { catalogId } = await import('../src/domain/catalogId.ts');
const { parseGatewayJob } =
  await import('../src/features/scientific/data/dto/jobDto.ts');
extensionlessTypescript.deregister();

const gateway = URL.parse(process.env.AQUABLOOM_GATEWAY_URL?.trim() ?? '');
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
    'Configura AQUABLOOM_GATEWAY_URL con una URL HTTPS que termine en /api/v1.',
  );
  process.exit(2);
}

const base = gateway.href.replace(/\/$/, '');
const authBase = base.slice(0, -'/api/v1'.length);
const token = process.env.AQUABLOOM_TEST_JWT?.trim();
const jobId = catalogId.safeParse(
  process.env.AQUABLOOM_TEST_JOB_ID?.trim(),
).data;
const orgId = catalogId.safeParse(
  process.env.AQUABLOOM_TEST_ORGANIZATION_ID?.trim(),
).data;

async function get(url, headers = {}) {
  const response = await fetch(url, {
    headers: { Accept: 'application/json', ...headers },
    redirect: 'error',
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

let incomplete = false;
function report(label, state, detail) {
  console.log(JSON.stringify({ check: label, state, detail }));
  if (state !== 'ok' && state !== 'optional') incomplete = true;
}

async function check(label, action, summarize = (result) => result) {
  try {
    const detail = await action();
    report(label, 'ok', summarize(detail));
    return detail;
  } catch (error) {
    const http = /^(HTTP \d{3}|servicio degradado)$/.test(error.message)
      ? error.message
      : null;
    const kind =
      error.name === 'TimeoutError'
        ? 'tiempo agotado'
        : 'red o respuesta inválida';
    report(label, 'failed', http ?? kind);
  }
}

await check('salud', async () => {
  const { status } = await get(base + '/health');
  if (status === 'degraded') throw new Error('servicio degradado');
  if (status !== 'ok') throw new Error('health');
  return 'ok';
});

if (token) {
  await check('sesión', async () => {
    const profile = await get(authBase + '/auth/me', {
      Authorization: `Bearer ${token}`,
    });
    if (!profile || typeof profile !== 'object' || Array.isArray(profile))
      throw new Error('profile');
    return 'sesión aceptada';
  });
} else {
  report('sesión', 'blocked', 'Falta AQUABLOOM_TEST_JWT.');
}

const lakeId = await check('catálogo Panguipulli', async () => {
  const raw = await get(base + '/lakes?text=Panguipulli&page=1&limit=20');
  const lakes = lakeListSchema
    .parse(raw)
    .items.filter((lake) => /panguipulli/i.test(lake.name));
  if (lakes.length !== 1) {
    report('coincidencia Panguipulli', 'blocked', lakes.length);
    throw new Error('catalog');
  }
  return lakes[0].id;
});

if (lakeId) {
  const detail = await check(
    'detalle Panguipulli',
    async () => {
      const detail = lakeDetailSchema.parse(
        await get(base + '/lakes/' + lakeId),
      );
      if (
        detail.id.toLowerCase() !== lakeId.toLowerCase() ||
        !/panguipulli/i.test(detail.name)
      )
        throw new Error('lake');
      return detail;
    },
    (detail) => detail.id,
  );
  if (detail) {
    await check('geometría de MapLibre', () => {
      const feature = lakeFeature(detail);
      if (
        !feature ||
        !isDeepStrictEqual(
          feature.geometry.coordinates,
          detail.geom.coordinates,
        )
      )
        throw new Error('geometry');
      return { type: feature.geometry.type, bounds: lakeBounds(feature) };
    });
  } else {
    report(
      'geometría de MapLibre',
      'blocked',
      'Hace falta el detalle publicado.',
    );
  }
} else {
  report(
    'detalle Panguipulli',
    'blocked',
    'Hace falta un UUID de la respuesta de catálogo.',
  );
  report(
    'geometría de MapLibre',
    'blocked',
    'Hace falta el detalle publicado.',
  );
}

if (jobId && orgId && token) {
  await check('trabajo científico', async () => {
    const job = parseGatewayJob(
      jobId,
      await get(base + '/executions/' + jobId, {
        Authorization: `Bearer ${token}`,
        'X-Organization-ID': orgId,
      }),
    );
    return { status: job.status, updated_at: job.updated_at };
  });
} else if (
  process.env.AQUABLOOM_TEST_JOB_ID ||
  process.env.AQUABLOOM_TEST_ORGANIZATION_ID
) {
  report(
    'trabajo científico',
    'blocked',
    'Configura JWT, UUID del trabajo y UUID de organización.',
  );
} else {
  report('trabajo científico', 'optional', 'Sin datos de prueba científica.');
}

process.exitCode = incomplete ? 1 : 0;
