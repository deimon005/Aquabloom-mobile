import { test, expect } from '@playwright/test';
import { gatewayRoutes, gatewaySession } from './gatewayFixture';

const lake = {
  id: '11111111-1111-4111-8111-111111111111',
  name: 'Lago de prueba',
  region: 'Los Ríos',
  status: 'active',
  description: 'Detalle de prueba E2E',
  geom: {
    type: 'Polygon',
    coordinates: [
      [
        [-72, -39],
        [-71, -39],
        [-71, -38],
        [-72, -39],
      ],
    ],
  },
  created_at: '2026-09-01T00:00:00Z',
  updated_at: '2026-09-01T00:00:00Z',
};
test('gateway login with MFA, private profile, catalog and lake detail', async ({
  page,
}) => {
  let authenticated = false;
  await page.route(gatewayRoutes.auth, async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/auth/login') {
      expect(route.request().method()).toBe('POST');
      const credentials = route.request().postDataJSON();
      expect(credentials).toMatchObject({
        email: 'demian@example.test',
        password: 'fixture-password',
      });
      if (credentials.second_factor !== '654321') {
        await route.fulfill({
          status: 401,
          json: {
            error: 'Unauthorized',
            message: credentials.second_factor
              ? 'Segundo factor inválido.'
              : 'Se requiere el segundo factor.',
            details: {
              code: credentials.second_factor
                ? 'INVALID_SECOND_FACTOR'
                : 'MFA_REQUIRED',
            },
          },
        });
        return;
      }
      authenticated = true;
      await route.fulfill({
        json: gatewaySession('demian@example.test'),
      });
    } else if (path === '/auth/logout') {
      expect(route.request().method()).toBe('POST');
      expect(route.request().headers().authorization).toBe(
        'Bearer e2e-fixture-token',
      );
      authenticated = false;
      await route.fulfill({ status: 204 });
    } else {
      await route.fulfill({
        status: 404,
        json: { error: 'Unexpected fixture request' },
      });
    }
  });
  await page.route(gatewayRoutes.data, async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.startsWith('/api/v1/lakes')) {
      expect(authenticated).toBe(true);
      expect(route.request().headers().authorization).toBe(
        'Bearer e2e-fixture-token',
      );
    }
    if (path === '/api/v1/lakes')
      await route.fulfill({
        json: { items: [lake], page: 1, page_size: 20, total: 1 },
      });
    else if (path === `/api/v1/lakes/${lake.id}`)
      await route.fulfill({ json: lake });
    else if (path === `/api/v1/lakes/${lake.id}/stations`)
      await route.fulfill({ json: [] });
    else await route.fulfill({ json: { status: 'ok' } });
  });
  await page.goto('/profile');
  await expect(page).toHaveURL(/\/login\?returnTo=/);
  await page
    .getByLabel('Correo electrónico', { exact: true })
    .fill('demian@example.test');
  await page.getByLabel('Contraseña', { exact: true }).fill('fixture-password');
  await page
    .getByRole('button', { name: 'Iniciar sesión', exact: true })
    .click();
  const code = page.getByLabel('Código de verificación', { exact: true });
  await code.fill('123456');
  await page
    .getByRole('button', { name: 'Iniciar sesión', exact: true })
    .click();
  await expect(
    page.getByText(/El código de verificación es incorrecto/),
  ).toBeVisible();
  await code.fill('654321');
  await page
    .getByRole('button', { name: 'Iniciar sesión', exact: true })
    .click();
  await expect(page).toHaveURL(/\/profile$/);
  await expect(
    page.getByText('demian@example.test', { exact: true }),
  ).toBeVisible();
  // The tab content must be the label alone, without the navigator's fallback glyph.
  for (const label of ['Inicio', 'Catálogo', 'Mapa', 'Perfil']) {
    const tab = page.getByRole('tab', { name: label, exact: true });
    await expect(tab).toBeVisible();
    await expect(tab).toHaveText(label);
    await expect(tab).toHaveAttribute(
      'aria-selected',
      label === 'Perfil' ? 'true' : 'false',
    );
  }
  await page.getByRole('tab', { name: 'Catálogo', exact: true }).click();
  await expect(
    page.getByRole('tab', { name: 'Catálogo', exact: true }),
  ).toHaveAttribute('aria-selected', 'true');
  await page
    .getByRole('button', {
      name: `Ver detalle de ${lake.name}, ${lake.region}`,
    })
    .click();
  await expect(page).toHaveURL(new RegExp(`/lakes/${lake.id}$`));
  await expect(
    page.getByText('Estaciones de monitoreo', { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText(lake.description, { exact: true }).filter({ visible: true }),
  ).toBeVisible();

  await page.getByRole('link', { name: 'Volver al catálogo' }).click();
  await page.getByRole('tab', { name: 'Perfil', exact: true }).click();
  await page.getByRole('button', { name: /Cerrar sesión/i }).click();
  await expect(
    page.getByRole('heading', { name: 'Iniciar sesión' }).last(),
  ).toBeVisible();
  expect(authenticated).toBe(false);
  await expect(
    page.getByText('demian@example.test', { exact: true }),
  ).toHaveCount(0);
  await page.goto(`/lakes/${lake.id}/observations`);
  await expect(page).toHaveURL(/\/login\?returnTo=/);
  await expect(page.getByLabel('Nota de terreno', { exact: true })).toHaveCount(
    0,
  );
});
