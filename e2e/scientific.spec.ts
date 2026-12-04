import { AxeBuilder } from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { gatewayRoutes, gatewaySession } from './gatewayFixture';

const lakeId = '11111111-1111-4111-8111-111111111111';
test.use({ viewport: { width: 390, height: 844 } });
test('loads gateway estimates and keeps the scientific demo local', async ({
  page,
}, testInfo) => {
  const scientificRequests: string[] = [];
  await page.route(gatewayRoutes.auth, async (route) => {
    if (new URL(route.request().url()).pathname !== '/auth/login') {
      await route.fulfill({ status: 404, json: {} });
      return;
    }
    await route.fulfill({
      json: gatewaySession('franco@example.test'),
    });
  });
  await page.route(gatewayRoutes.data, async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.pathname === `/api/v1/lakes/${lakeId}/estimates`) {
      scientificRequests.push(url.pathname + url.search);
      expect(request.headers().authorization).toBe('Bearer e2e-fixture-token');
      await route.fulfill({
        json: {
          items: [
            {
              id: '55555555-5555-4555-8555-555555555555',
              lake_id: lakeId,
              point_id: 'P-API-01',
              value: 3.2,
              unit: 'mg/m³',
              variable: 'chlorophyll-a',
              observed_at: '2026-10-21T12:30:00+00:00',
              status: 'experimental',
              warnings: [],
            },
          ],
          model_status: 'experimental',
          scope: 'historical_dataset_points',
        },
      });
    } else if (url.pathname.includes('/scientific/jobs/')) {
      scientificRequests.push(url.pathname);
      await route.fulfill({ status: 404, json: {} });
    } else {
      await route.fulfill({ json: { status: 'ok' } });
    }
  });
  await page.goto(`/lakes/${lakeId}/estimates`);
  await expect(page).toHaveURL(/\/login\?returnTo=/);
  await page
    .getByLabel('Correo electrónico', { exact: true })
    .fill('franco@example.test');
  await page.getByLabel('Contraseña', { exact: true }).fill('fixture-password');
  await page
    .getByRole('button', { name: 'Iniciar sesión', exact: true })
    .click();
  await expect(page).toHaveURL(new RegExp(`/lakes/${lakeId}/estimates$`));
  await expect(
    page.getByRole('button', { name: 'Ver estimación P-API-01', exact: true }),
  ).toBeVisible();
  const demo = page.getByRole('button', {
    name: 'Abrir demostración local',
    exact: true,
  });
  await expect(demo).toBeVisible();
  await demo.focus();
  await page.keyboard.press('Enter');
  await expect(
    page
      .getByText(/DEMOSTRACIÓN LOCAL.*Datos sintéticos/)
      .filter({ visible: true }),
  ).toBeVisible();
  const detail = page.getByRole('button', {
    name: 'Ver estimación P-DEMO-01',
    exact: true,
  });
  await detail.focus();
  await page.keyboard.press('Enter');
  await expect(
    page.getByText('Escena de origen: scene-demo', { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText('Versión de modelo: 0.0-demo', { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText('Dataset: No informado', { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText(/Incertidumbre calibrada: no informada/),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: testInfo.outputPath('scientific-detail-demo.png'),
    fullPage: true,
  });
  await page
    .getByRole('link', { name: 'Volver a estimaciones del lago', exact: true })
    .click();
  await page.context().setOffline(true);
  await expect(page.getByText('Sin conexión', { exact: true })).toBeVisible();
  await page
    .getByRole('button', { name: 'Ver trabajo de demostración', exact: true })
    .click();
  await expect(
    page.getByText('Estado: En ejecución', { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText('Progreso informado: 30%', { exact: true }),
  ).toBeVisible();
  await page
    .getByRole('button', { name: 'Ejemplo: Fallido', exact: true })
    .click();
  await expect(
    page
      .getByText('Estado: Fallido', { exact: true })
      .filter({ visible: true }),
  ).toBeVisible();
  await expect(
    page
      .getByText('Progreso no informado por la API.', { exact: true })
      .filter({ visible: true }),
  ).toBeVisible();
  await expect(page.getByText('Sin conexión', { exact: true })).toBeVisible();
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  await testInfo.attach('axe-scientific-job-offline', {
    body: JSON.stringify(results, null, 2),
    contentType: 'application/json',
  });
  expect(results.violations).toEqual([]);
  expect(scientificRequests).toEqual([`/api/v1/lakes/${lakeId}/estimates`]);
});
