import { expect, test } from '@playwright/test';

test('lets a reviewer recover from an unknown route and navigate with the keyboard', async ({
  page,
}) => {
  await page.route('https://api.aquabloom.invalid/**', (route) =>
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
    page.getByRole('heading', { name: 'AquaBloom Sur' }),
  ).toBeVisible();
  await expect(
    page.getByRole('tab', { name: 'Inicio', exact: true }),
  ).toHaveAttribute('aria-selected', 'true');
});
