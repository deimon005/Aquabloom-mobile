import { z } from 'zod';

const apiBase = process.argv.slice(2).find((argument) => argument !== '--');
if (!apiBase) {
  console.error('Uso: pnpm run qa:preview -- https://servidor.example/api/v1');
  process.exit(2);
}

const url = new URL(apiBase);
if (
  !['http:', 'https:'].includes(url.protocol) ||
  url.username ||
  url.password ||
  url.search ||
  url.hash
) {
  throw new Error(
    'Indica una base HTTP(S) sin credenciales, parámetros ni fragmentos.',
  );
}

const origin = url.href.replace(/\/+$/, '');
const endpoints = [
  { path: '/health', schema: z.object({ status: z.literal('ok') }) },
  {
    path: '/lakes?page=1&limit=1',
    schema: z.object({
      items: z.array(z.object({ id: z.string(), name: z.string() })).max(1),
      page: z.literal(1),
      page_size: z.literal(1),
      total: z.number().int().nonnegative(),
    }),
  },
];

const results = await Promise.all(
  endpoints.map(async ({ path, schema }) => {
    try {
      const response = await fetch(origin + path, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(15000),
        redirect: 'error',
      });
      if (!response.ok) return { path, status: response.status, ok: false };
      const payload = await response.json();
      const result = schema.safeParse(payload);
      return {
        path,
        status: response.status,
        ...(path === '/health' &&
        typeof payload?.status === 'string' &&
        ['ok', 'degraded'].includes(payload.status)
          ? { service: payload.status }
          : {}),
        ok: result.success,
      };
    } catch (error) {
      return {
        path,
        ok: false,
        error: error instanceof Error ? error.name : 'Error',
      };
    }
  }),
);

for (const result of results) console.log(JSON.stringify(result));
if (results.some(({ ok }) => !ok)) process.exitCode = 1;
