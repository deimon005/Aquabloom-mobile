import { AxeBuilder } from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { gatewayRoutes } from './gatewayFixture';

test.use({ viewport: { width: 360, height: 800 } });

const targets = [
  { path: '/login', ready: 'Correo electrónico', name: 'inicio de sesión' },
  { path: '/catalog', ready: 'Nombre del lago', name: 'catálogo' },
] as const;

for (const target of targets) {
  test(`detects automated WCAG A/AA violations in ${target.name}`, async ({
    page,
  }, testInfo) => {
    await page.route(gatewayRoutes.data, (route) =>
      route.fulfill({ json: { items: [], page: 1, page_size: 20, total: 0 } }),
    );
    await page.goto(target.path);
    await expect(page.getByLabel(target.ready, { exact: true })).toBeVisible();
    if (target.path === '/catalog') {
      await expect(page.getByText(/No hay lagos/)).toBeVisible();
    }

    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();
    await testInfo.attach('axe-results', {
      body: JSON.stringify(results, null, 2),
      contentType: 'application/json',
    });

    const violations = results.violations.map(({ id, impact, nodes }) => ({
      id,
      impact,
      targets: nodes.map((node) => node.target),
    }));
    expect(violations).toEqual([]);
  });
}
