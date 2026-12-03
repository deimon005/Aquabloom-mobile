import { expect, test } from '@playwright/test';
import { gatewayRoutes, gatewaySession } from './gatewayFixture';

const lake = {
  id: '11111111-1111-4111-8111-111111111111',
  name: 'Lago Panguipulli',
  region: 'Los Ríos',
  status: 'active',
  description:
    'Datos de prueba para revisar la interfaz, sin consulta a producción.',
  geom: {},
  stations_count: 0,
  created_at: '2026-11-03T00:00:00Z',
  updated_at: '2026-11-03T00:00:00Z',
};

test.use({ viewport: { width: 390, height: 844 } });

test('recorre el diseño restaurado y conserva la navegación del Gateway', async ({
  page,
}, testInfo) => {
  await page.route(gatewayRoutes.auth, (route) =>
    route.fulfill({ json: gatewaySession('reviewer@example.test') }),
  );
  await page.route(gatewayRoutes.data, (route) => {
    const path = new URL(route.request().url()).pathname;
    const json =
      path === '/api/v1/lakes'
        ? {
            items: [
              {
                ...lake,
                id: '22222222-2222-4222-8222-222222222222',
                name: 'Demo APK - Laguna Norte',
              },
              {
                ...lake,
                id: '33333333-3333-4333-8333-333333333333',
                name: 'EVAL - Lago de prueba',
              },
              lake,
            ],
            page: 1,
            page_size: 20,
            total: 3,
          }
        : path === `/api/v1/lakes/${lake.id}`
          ? lake
          : path.endsWith('/stations')
            ? []
            : { status: 'ok' };
    return route.fulfill({ json });
  });
  const capture = async (name: string) => {
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
    await testInfo.attach(name, {
      body: await page.screenshot({ fullPage: false }),
      contentType: 'image/png',
    });
  };

  await page.goto('/');
  await expect(page.getByText('API disponible', { exact: true })).toBeVisible();
  await expect(page.getByText(/Conoce, observa/)).toBeVisible();
  for (const label of ['Inicio', 'Catálogo', 'Mapa', 'Perfil']) {
    await expect(
      page
        .getByRole('tab', { name: label, exact: true })
        .getByText(label, { exact: true }),
    ).toBeInViewport({ ratio: 1 });
  }
  await capture('01-inicio');

  await page.getByRole('tab', { name: 'Catálogo', exact: true }).click();
  await expect(page.getByText('3 lagos', { exact: true })).toBeVisible();
  await expect(
    page.getByRole('button', {
      name: 'Ver detalle de Demo APK - Laguna Norte, Los Ríos',
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', {
      name: 'Ver detalle de EVAL - Lago de prueba, Los Ríos',
      exact: true,
    }),
  ).toBeVisible();
  await page
    .getByRole('button', {
      name: 'Ver detalle de Lago Panguipulli, Los Ríos',
      exact: true,
    })
    .click();
  await expect(
    page.getByRole('heading', { name: lake.name, exact: true }),
  ).toBeVisible();
  await capture('02-ficha-lago');
  await page
    .getByRole('link', { name: 'Volver al catálogo', exact: true })
    .click();
  await expect(
    page.getByRole('button', {
      name: 'Ver detalle de Lago Panguipulli, Los Ríos',
      exact: true,
    }),
  ).toBeVisible();
  await capture('03-catalogo');

  await page.goto('/login?returnTo=%2Fprofile');
  await expect(
    page.getByLabel('Correo electrónico', { exact: true }),
  ).toBeVisible();
  await capture('04-inicio-sesion');
  await page
    .getByLabel('Correo electrónico', { exact: true })
    .fill('reviewer@example.test');
  await page.getByLabel('Contraseña', { exact: true }).fill('fixture-password');
  await page
    .getByRole('button', { name: 'Iniciar sesión', exact: true })
    .click();
  await expect(page).toHaveURL(/\/profile$/);
  await expect(
    page.getByText('reviewer@example.test', { exact: true }),
  ).toBeVisible();
  await capture('05-perfil');
});
