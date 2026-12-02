import { expect, test } from '@playwright/test';
import { gatewayRoutes } from './gatewayFixture';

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

test('repeated anonymous Profile navigation keeps the sign-in screen usable', async ({
  page,
}) => {
  await page.route(gatewayRoutes.data, (route) =>
    route.fulfill({ json: { status: 'ok' } }),
  );
  for (let attempt = 0; attempt < 3; attempt++) {
    await page.goto('/');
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
  }
});
