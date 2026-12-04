import { expect, test } from '@playwright/test';
import { gatewayRoutes, gatewaySession } from './gatewayFixture';

test.use({ viewport: { width: 390, height: 844 } });

const id = '11111111-1111-4111-8111-111111111111';
const lake = {
  id,
  name: 'Lago Panguipulli (demostración)',
  region: 'Los Ríos',
  status: 'active',
  description: 'Ejemplo para probar navegación local',
  geom: {},
  created_at: '2026-10-01T00:00:00Z',
  updated_at: '2026-10-01T00:00:00Z',
};

test('lake to authenticated observation, validation, local save and recovery', async ({
  page,
}, testInfo) => {
  await page.route(gatewayRoutes.auth, async (route) => {
    if (new URL(route.request().url()).pathname === '/auth/login') {
      await route.fulfill({
        json: gatewaySession('franco@example.test'),
      });
    } else
      await route.fulfill({
        status: 404,
        json: { error: 'Unexpected auth request' },
      });
  });
  const writes: string[] = [];
  await page.route(gatewayRoutes.data, async (route) => {
    if (route.request().method() !== 'GET') writes.push(route.request().url());
    const path = new URL(route.request().url()).pathname;
    if (path === `/api/v1/lakes/${id}`) await route.fulfill({ json: lake });
    else if (path === `/api/v1/lakes/${id}/stations`)
      await route.fulfill({ json: [] });
    else await route.fulfill({ json: { status: 'ok' } });
  });
  await page.goto(`/lakes/${id}`);
  await page
    .getByRole('button', { name: 'Observaciones de terreno', exact: true })
    .click();
  await expect(page).toHaveURL(/\/login\?returnTo=/);
  await page
    .getByLabel('Correo electrónico', { exact: true })
    .fill('franco@example.test');
  await page.getByLabel('Contraseña', { exact: true }).fill('fixture-password');
  await page
    .getByRole('button', { name: 'Iniciar sesión', exact: true })
    .click();
  await expect(page).toHaveURL(new RegExp(`/lakes/${id}/observations$`));
  await expect(
    page.getByLabel(`Lago seleccionado: ${lake.name}`, { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Finalizar observación', exact: true }),
  ).toBeDisabled();
  await page
    .getByLabel('Fecha y hora de la observación', { exact: true })
    .fill('2026-02-30 12:00');
  await page
    .getByRole('button', { name: 'Guardar borrador local', exact: true })
    .click();
  await expect(
    page.getByText('Ingresa una fecha real con formato AAAA-MM-DD HH:mm.', {
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    page.getByLabel('Fecha y hora de la observación', { exact: true }),
  ).toBeFocused();
  await page
    .getByLabel('Fecha y hora de la observación', { exact: true })
    .fill('2026-10-07 14:30');
  await page
    .getByLabel('Fecha y hora de la observación', { exact: true })
    .press('Enter');
  await expect(
    page.getByRole('textbox', { name: 'Nota de terreno', exact: true }),
  ).toBeFocused();
  await page
    .getByRole('textbox', { name: 'Nota de terreno', exact: true })
    .fill('Nota de demostración guardada localmente');
  await page
    .getByRole('button', { name: 'Tomar fotografía', exact: true })
    .click();
  await expect(
    page.getByText(
      'La captura de cámara y ubicación está disponible en Android/iOS. En web puedes editar el borrador de texto.',
      { exact: true },
    ),
  ).toBeVisible();
  await expect(
    page.getByRole('textbox', { name: 'Nota de terreno', exact: true }),
  ).toHaveValue('Nota de demostración guardada localmente');
  await page
    .getByRole('button', { name: 'Capturar ubicación', exact: true })
    .click();
  await expect(
    page.getByRole('button', { name: 'Finalizar observación', exact: true }),
  ).toBeDisabled();
  await page.context().setOffline(true);
  await expect(page.getByText('Sin conexión', { exact: true })).toBeVisible();
  await page
    .getByRole('button', { name: 'Guardar borrador local', exact: true })
    .click();
  await expect(
    page
      .getByText('Guardado local · Pendiente de envío', { exact: true })
      .filter({ visible: true }),
  ).toBeVisible();
  await expect(
    page.getByText('Sin envío al servidor · No validado', { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText(
      'Captura incompleta · Faltan fotografía disponible y ubicación.',
      { exact: true },
    ),
  ).toBeVisible();
  await page.context().setOffline(false);
  await expect(page.getByText('Sin conexión', { exact: true })).toHaveCount(0);
  await expect(
    page.getByText('Guardado local · Pendiente de envío', { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('textbox', { name: 'Nota de terreno', exact: true }),
  ).toHaveValue('Nota de demostración guardada localmente');
  expect(writes).toEqual([]);
  await page.screenshot({
    path: testInfo.outputPath('observation-saved.png'),
    fullPage: true,
  });
  await page.getByRole('link', { name: 'Volver al lago', exact: true }).click();
  await page
    .getByRole('button', { name: 'Observaciones de terreno', exact: true })
    .click();
  await expect(
    page.getByRole('textbox', { name: 'Nota de terreno', exact: true }),
  ).toHaveValue('Nota de demostración guardada localmente');
  await expect(
    page
      .getByText(/Vista web: guardado sólo durante esta sesión/)
      .filter({ visible: true }),
  ).toBeVisible();
  await page
    .getByRole('button', { name: 'Nuevo borrador', exact: true })
    .click();
  await page
    .getByRole('textbox', { name: 'Nota de terreno', exact: true })
    .fill('Segundo borrador independiente');
  await page
    .getByRole('button', { name: 'Guardar borrador local', exact: true })
    .click();
  await expect(
    page
      .getByText('Guardado local · Pendiente de envío', { exact: true })
      .filter({ visible: true }),
  ).toBeVisible();
  await page
    .getByRole('button', { name: 'Ver borradores guardados', exact: true })
    .click();
  await expect(
    page.getByRole('button', { name: /Abrir borrador del/ }),
  ).toHaveCount(2);
  await page
    .getByRole('button', {
      name: /Abrir borrador del.*Nota de demostración guardada localmente/,
    })
    .click();
  await expect(
    page.getByRole('textbox', { name: 'Nota de terreno', exact: true }),
  ).toHaveValue('Nota de demostración guardada localmente');
  await page
    .getByRole('textbox', { name: 'Nota de terreno', exact: true })
    .fill('Primera nota editada');
  await page
    .getByRole('button', { name: 'Guardar borrador local', exact: true })
    .click();
  await expect(
    page
      .getByText('Guardado local · Pendiente de envío', { exact: true })
      .filter({ visible: true }),
  ).toBeVisible();
  await page
    .getByRole('button', { name: 'Ver borradores guardados', exact: true })
    .click();
  await expect(
    page.getByRole('button', { name: /Abrir borrador del/ }),
  ).toHaveCount(2);
  await page
    .getByRole('button', { name: /Abrir borrador del.*Primera nota editada/ })
    .click();
  await page
    .getByRole('button', { name: 'Eliminar borrador', exact: true })
    .click();
  await page
    .getByRole('button', { name: 'Conservar borrador', exact: true })
    .click();
  await expect(
    page.getByRole('textbox', { name: 'Nota de terreno', exact: true }),
  ).toHaveValue('Primera nota editada');
  await page
    .getByRole('button', { name: 'Eliminar borrador', exact: true })
    .click();
  await page
    .getByRole('button', { name: 'Confirmar eliminación', exact: true })
    .click();
  await expect(
    page.getByText('Borrador y fotografías locales eliminados.', {
      exact: true,
    }),
  ).toBeVisible();
  await page
    .getByRole('button', { name: 'Ver borradores guardados', exact: true })
    .click();
  await expect(
    page.getByRole('button', { name: /Abrir borrador del/ }),
  ).toHaveCount(1);
  await page
    .getByRole('button', {
      name: /Abrir borrador del.*Segundo borrador independiente/,
    })
    .click();
  await expect(
    page.getByRole('textbox', { name: 'Nota de terreno', exact: true }),
  ).toHaveValue('Segundo borrador independiente');
  await page.screenshot({
    path: testInfo.outputPath('drafts-recovered.png'),
    fullPage: true,
  });
  expect(writes).toEqual([]);
});

test('AQU-337: preserves unsaved edits and UUID when reconnecting mid-edit', async ({
  page,
}) => {
  await page.route(gatewayRoutes.auth, async (route) => {
    if (new URL(route.request().url()).pathname === '/auth/login') {
      await route.fulfill({
        json: gatewaySession('jose-offline-qa@example.test'),
      });
    } else {
      await route.fulfill({ status: 204 });
    }
  });
  const writes: string[] = [];
  let lakeRequests = 0;
  await page.route(gatewayRoutes.data, async (route) => {
    if (route.request().method() !== 'GET') writes.push(route.request().url());
    const path = new URL(route.request().url()).pathname;
    if (path === `/api/v1/lakes/${id}`) {
      lakeRequests += 1;
      await route.fulfill({
        json: {
          ...lake,
          name:
            lakeRequests > 1
              ? 'Lago Panguipulli reconectado (demostración)'
              : lake.name,
        },
      });
    } else if (path === `/api/v1/lakes/${id}/stations`) {
      await route.fulfill({ json: [] });
    } else {
      await route.fulfill({ json: { status: 'ok' } });
    }
  });

  await page.goto(`/lakes/${id}/observations`);
  await expect(page).toHaveURL(/\/login\?returnTo=/);
  await page
    .getByLabel('Correo electrónico', { exact: true })
    .fill('jose-offline-qa@example.test');
  await page.getByLabel('Contraseña', { exact: true }).fill('fixture-password');
  await page
    .getByRole('button', { name: 'Iniciar sesión', exact: true })
    .click();
  await expect(page).toHaveURL(new RegExp(`/lakes/${id}/observations$`));

  const noteInput = page.getByRole('textbox', {
    name: 'Nota de terreno',
    exact: true,
  });
  await noteInput.fill('Borrador sintético inicial');
  await page
    .getByRole('button', { name: 'Guardar borrador local', exact: true })
    .click();
  await expect(
    page
      .getByText('Guardado local · Pendiente de envío', { exact: true })
      .filter({ visible: true }),
  ).toBeVisible();

  await page.context().setOffline(true);
  await expect(page.getByText('Sin conexión', { exact: true })).toBeVisible();
  await noteInput.fill('Edición sin guardar durante modo offline (sintético)');
  await expect(
    page.getByText('En edición · Cambios sin guardar', { exact: true }),
  ).toBeVisible();

  await page.context().setOffline(false);
  await expect(page.getByText('Sin conexión', { exact: true })).toHaveCount(0);
  await expect(noteInput).toHaveValue(
    'Edición sin guardar durante modo offline (sintético)',
  );
  await expect(
    page.getByText('En edición · Cambios sin guardar', { exact: true }),
  ).toBeVisible();

  await page
    .getByRole('button', { name: 'Guardar borrador local', exact: true })
    .click();
  await expect(
    page
      .getByText('Guardado local · Pendiente de envío', { exact: true })
      .filter({ visible: true }),
  ).toBeVisible();
  await page
    .getByRole('button', { name: 'Ver borradores guardados', exact: true })
    .click();
  await expect(
    page.getByRole('button', { name: /Abrir borrador del/ }),
  ).toHaveCount(1);
  await expect(
    page.getByRole('button', {
      name: /Edición sin guardar durante modo offline \(sintético\)/,
    }),
  ).toBeVisible();
  expect(writes).toEqual([]);
});

test('AQU-327/AQU-351: isolates session drafts between accounts and restores owner draft on return', async ({
  page,
}) => {
  const accounts: Record<string, ReturnType<typeof gatewaySession>> = {
    'cuenta-a-qa@example.test': {
      ...gatewaySession('cuenta-a-qa@example.test'),
      user: {
        ...gatewaySession('cuenta-a-qa@example.test').user,
        id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      },
    },
    'cuenta-b-qa@example.test': {
      ...gatewaySession('cuenta-b-qa@example.test'),
      user: {
        ...gatewaySession('cuenta-b-qa@example.test').user,
        id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
      },
    },
  };
  await page.route(gatewayRoutes.auth, async (route) => {
    const { pathname } = new URL(route.request().url());
    if (pathname === '/auth/login') {
      const body = route.request().postDataJSON() as { email: string };
      const session = accounts[body.email];
      await route.fulfill({
        status: session ? 200 : 401,
        json: session ?? { error: 'Invalid credentials' },
      });
    } else if (pathname === '/auth/logout') {
      await route.fulfill({ status: 204 });
    } else {
      await route.fulfill({ status: 404, json: { error: 'Unexpected' } });
    }
  });
  await page.route(gatewayRoutes.data, async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/v1/lakes') {
      await route.fulfill({
        json: { items: [lake], page: 1, page_size: 20, total: 1 },
      });
    } else if (path === `/api/v1/lakes/${id}`) {
      await route.fulfill({ json: lake });
    } else if (path === `/api/v1/lakes/${id}/stations`) {
      await route.fulfill({ json: [] });
    } else {
      await route.fulfill({ json: { status: 'ok' } });
    }
  });

  async function signIn(email: string) {
    await page.getByLabel('Correo electrónico', { exact: true }).fill(email);
    await page
      .getByLabel('Contraseña', { exact: true })
      .fill('fixture-password');
    await page
      .getByRole('button', { name: 'Iniciar sesión', exact: true })
      .click();
  }

  async function openLakeObservationsViaUi() {
    await page.getByRole('tab', { name: 'Catálogo', exact: true }).click();
    await page
      .getByRole('button', {
        name: `Ver detalle de ${lake.name}, ${lake.region}`,
        exact: true,
      })
      .click();
    await page
      .getByRole('button', { name: 'Observaciones de terreno', exact: true })
      .click();
    await expect(page).toHaveURL(new RegExp(`/lakes/${id}/observations$`));
  }

  await page.goto('/profile');
  await expect(page).toHaveURL(/\/login\?returnTo=/);
  await signIn('cuenta-a-qa@example.test');
  await expect(page).toHaveURL(/\/profile$/);
  await openLakeObservationsViaUi();

  const noteInput = page.getByRole('textbox', {
    name: 'Nota de terreno',
    exact: true,
  });
  await noteInput.fill('Borrador privado sintético cuenta A');
  await page
    .getByRole('button', { name: 'Guardar borrador local', exact: true })
    .click();
  await expect(
    page
      .getByText('Guardado local · Pendiente de envío', { exact: true })
      .filter({ visible: true }),
  ).toBeVisible();

  await page.getByRole('link', { name: 'Volver al lago', exact: true }).click();
  await page
    .getByRole('link', { name: 'Volver al catálogo', exact: true })
    .click();
  await page.getByRole('tab', { name: 'Perfil', exact: true }).click();
  await page
    .getByRole('button', { name: 'Cerrar sesión', exact: true })
    .click();
  await expect(page).toHaveURL(/\/login\?returnTo=/);

  await signIn('cuenta-b-qa@example.test');
  await expect(
    page.getByRole('tab', { name: 'Catálogo', exact: true }),
  ).toBeVisible();
  await openLakeObservationsViaUi();
  await expect(noteInput).toHaveValue('');
  await page
    .getByRole('button', { name: 'Ver borradores guardados', exact: true })
    .click();
  await expect(
    page.getByText('No tienes borradores guardados en este lago.', {
      exact: true,
    }),
  ).toBeVisible();

  await page.getByRole('link', { name: 'Volver al lago', exact: true }).click();
  await page
    .getByRole('link', { name: 'Volver al catálogo', exact: true })
    .click();
  await page.getByRole('tab', { name: 'Perfil', exact: true }).click();
  await page
    .getByRole('button', { name: 'Cerrar sesión', exact: true })
    .click();
  await expect(page).toHaveURL(/\/login\?returnTo=/);

  await signIn('cuenta-a-qa@example.test');
  await expect(
    page.getByRole('tab', { name: 'Catálogo', exact: true }),
  ).toBeVisible();
  await openLakeObservationsViaUi();
  await expect(noteInput).toHaveValue('Borrador privado sintético cuenta A');
});
