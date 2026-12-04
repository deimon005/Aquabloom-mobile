import { expect, test } from '@playwright/test';
import { gatewayRoutes } from './gatewayFixture';

test('keeps the four tab labels visible and usable in a narrow viewport', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.route(gatewayRoutes.data, (route) =>
    route.fulfill({ json: { status: 'ok' } }),
  );
  await page.goto('/');

  for (const name of ['Inicio', 'Catálogo', 'Mapa', 'Perfil']) {
    const tab = page.getByRole('tab', { name, exact: true });
    await expect(tab).toBeInViewport({ ratio: 1 });
    await expect(tab.getByText(name, { exact: true })).toBeInViewport({
      ratio: 1,
    });
  }

  const catalog = page.getByRole('tab', { name: 'Catálogo', exact: true });
  await catalog.click();
  await expect(catalog).toHaveAttribute('aria-selected', 'true');
  const home = page.getByRole('tab', { name: 'Inicio', exact: true });
  await home.click();
  await expect(home).toHaveAttribute('aria-selected', 'true');
});

test('lets a reviewer recover from an unknown route and navigate with the keyboard', async ({
  page,
}) => {
  await page.route(gatewayRoutes.data, (route) =>
    route.fulfill({ json: { status: 'ok' } }),
  );
  await page.goto('/ruta-movil-inexistente');
  await expect(
    page.getByRole('heading', { name: 'Página no encontrada' }),
  ).toBeVisible();

  const home = page.getByRole('link', { name: 'Volver al inicio' });
  await home.focus();
  await expect(home).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/$/);
  await expect(
    page.getByRole('heading', { name: 'Panel general' }),
  ).toBeVisible();
  await expect(page.getByText('API disponible', { exact: true })).toBeVisible();
  await expect(
    page.getByRole('tab', { name: 'Inicio', exact: true }),
  ).toHaveAttribute('aria-selected', 'true');
});

test('repeated anonymous Profile navigation can return from sign-in', async ({
  page,
}) => {
  await page.route(gatewayRoutes.data, (route) =>
    route.fulfill({ json: { status: 'ok' } }),
  );
  await page.goto('/');
  for (let attempt = 0; attempt < 3; attempt++) {
    await expect(
      page.getByRole('heading', { name: 'Panel general', exact: true }),
    ).toBeVisible();
    await page.getByRole('tab', { name: 'Perfil', exact: true }).click();
    await expect(page).toHaveURL(/\/login\?returnTo=/);
    await expect(
      page.getByLabel('Correo electrónico', { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Iniciar sesión', exact: true }),
    ).toBeEnabled();
    await page
      .getByRole('button', { name: 'Volver atrás', exact: true })
      .click();
    await expect(page).toHaveURL(/\/$/);
    await expect(
      page.getByRole('heading', { name: 'Panel general', exact: true }),
    ).toBeVisible();
  }
});

test('direct sign-in has a visible keyboard-accessible return to home', async ({
  page,
}, testInfo) => {
  await page.route(gatewayRoutes.data, (route) =>
    route.fulfill({ json: { status: 'ok' } }),
  );
  await page.goto('/login');
  const back = page.getByRole('button', { name: 'Volver atrás', exact: true });
  await expect(back).toBeInViewport({ ratio: 1 });
  await back.focus();
  await expect(back).toBeFocused();
  await testInfo.attach('inicio-sesion-flecha', {
    body: await page.screenshot(),
    contentType: 'image/png',
  });
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/$/);
  await expect(
    page.getByRole('heading', { name: 'Panel general', exact: true }),
  ).toBeVisible();
});

test('canceling sign-in returns to the public lake without authenticating', async ({
  page,
}) => {
  const id = '11111111-1111-4111-8111-111111111111';
  const authRequests: string[] = [];
  await page.route(gatewayRoutes.auth, (route) => {
    authRequests.push(route.request().url());
    return route.fulfill({ status: 401, json: { error: 'Not signed in' } });
  });
  await page.route(gatewayRoutes.data, (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = path.endsWith(`/lakes/${id}`)
      ? {
          id,
          name: 'Lago de prueba de navegación',
          region: 'Los Ríos',
          status: 'active',
          description: '',
          geom: {},
          created_at: '2026-10-01T00:00:00Z',
          updated_at: '2026-10-01T00:00:00Z',
        }
      : path.endsWith('/stations')
        ? []
        : { status: 'ok' };
    return route.fulfill({ json });
  });
  await page.goto(`/lakes/${id}`);
  await page
    .getByRole('button', { name: 'Observaciones de terreno', exact: true })
    .click();
  await expect(page).toHaveURL(/\/login\?returnTo=/);
  await page.getByRole('button', { name: 'Volver atrás', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/lakes/${id}$`));
  await expect(
    page.getByRole('button', { name: 'Observaciones de terreno', exact: true }),
  ).toBeVisible();
  expect(authRequests).toEqual([]);
});
