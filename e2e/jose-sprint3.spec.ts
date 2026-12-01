import { expect, test, type Page } from '@playwright/test';

const budi = {
  id: '11111111-1111-4111-8111-111111111111',
  name: 'Lago Budi',
  region: 'La Araucanía',
  status: 'active',
  description: 'Fixture E2E de José; no es un dato ambiental.',
  geom: {
    type: 'Polygon',
    coordinates: [
      [
        [-73.4, -38.9],
        [-73.2, -38.9],
        [-73.2, -38.7],
        [-73.4, -38.9],
      ],
    ],
  },
  created_at: '2026-11-01T00:00:00Z',
  updated_at: '2026-11-01T00:00:00Z',
};
const panguipulli = {
  ...budi,
  id: '22222222-2222-4222-8222-222222222222',
  name: 'Lago Panguipulli',
  region: 'Los Ríos',
};
const evaluation = {
  ...budi,
  id: '33333333-3333-4333-8333-333333333333',
  name: 'EVAL - Lago de evaluación',
  description: '[AQUA-EVAL-V1] Fixture sintético excluido del catálogo normal.',
};

async function mockCatalog(page: Page, waitForPanguipulli?: Promise<void>) {
  await page.route('https://api.aquabloom.invalid/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/lakes') {
      await route.fulfill({
        json: {
          items: [evaluation, budi, panguipulli],
          page: 1,
          page_size: 100,
          total: 3,
        },
      });
      return;
    }
    for (const lake of [budi, panguipulli]) {
      if (path === `/lakes/${lake.id}`) {
        if (lake.id === panguipulli.id) await waitForPanguipulli;
        await route.fulfill({ json: lake });
        return;
      }
      if (path === `/lakes/${lake.id}/stations`) {
        await route.fulfill({ json: [] });
        return;
      }
    }
    await route.fulfill({ json: { status: 'ok' } });
  });
}

test.describe('José Jimenez · regresiones de la entrega Sprint 3', () => {
  test('excludes evaluation records and opens each field lake by its own UUID', async ({
    page,
  }, testInfo) => {
    await mockCatalog(page);
    await page.goto('/catalog');
    await expect(
      page.getByRole('heading', { name: '2 lagos', exact: true }),
    ).toBeVisible();
    await expect(page.getByText(evaluation.name, { exact: true })).toHaveCount(
      0,
    );
    for (const lake of [budi, panguipulli]) {
      await page
        .getByRole('button', {
          name: `Ver detalle de ${lake.name}, ${lake.region}`,
          exact: true,
        })
        .click();
      await expect(page).toHaveURL(new RegExp(`/lakes/${lake.id}$`));
      await expect(
        page.getByRole('heading', { name: lake.name, exact: true }),
      ).toBeVisible();
      await page
        .getByRole('link', { name: 'Volver al catálogo', exact: true })
        .click();
    }
    await page.screenshot({
      path: testInfo.outputPath('jose-catalog-filtered.png'),
      fullPage: true,
    });
  });

  test('keyboard lake selection handles a delayed response without retaining the previous lake', async ({
    page,
  }, testInfo) => {
    let releaseResponse!: () => void;
    const pendingResponse = new Promise<void>((resolve) => {
      releaseResponse = resolve;
    });
    await mockCatalog(page, pendingResponse);
    await page.goto('/map');
    await page
      .getByRole('button', {
        name: `Mostrar ${budi.name} en el mapa`,
        exact: true,
      })
      .click();
    await expect(
      page.getByRole('group', {
        name: `Mapa analítico de ${budi.name}`,
        exact: true,
      }),
    ).toBeVisible();
    try {
      await page
        .getByRole('button', {
          name: `Mostrar ${panguipulli.name} en el mapa`,
          exact: true,
        })
        .focus();
      await page.keyboard.press('Enter');
      await expect(
        page.getByText('Cargando polígono…', { exact: true }),
      ).toBeVisible();
      await expect(
        page.getByRole('group', {
          name: `Mapa analítico de ${budi.name}`,
          exact: true,
        }),
      ).toHaveCount(0);
    } finally {
      releaseResponse();
    }
    await expect(
      page.getByRole('group', {
        name: `Mapa analítico de ${panguipulli.name}`,
        exact: true,
      }),
    ).toBeVisible();
    await page
      .getByRole('button', {
        name: `Mostrar ${budi.name} en el mapa`,
        exact: true,
      })
      .focus();
    await page.keyboard.press('Enter');
    await expect(
      page.getByRole('group', {
        name: `Mapa analítico de ${budi.name}`,
        exact: true,
      }),
    ).toBeVisible();
    await expect(
      page.getByRole('group', {
        name: `Mapa analítico de ${panguipulli.name}`,
        exact: true,
      }),
    ).toHaveCount(0);
    await page.screenshot({
      path: testInfo.outputPath('jose-lake-switch-web.png'),
      fullPage: true,
    });
  });
});
