import { expect, test, type Page } from '@playwright/test';
import { gatewayRoutes, gatewaySession } from './gatewayFixture';

/**
 * AQU-314: Defensive web E2E coverage for private observation session expiry.
 *
 * Web policy: Gateway sessions live in memory only (`persistSession: false`)
 * and native AppState auto-refresh (`SessionLifecycle`) is inactive on web.
 * Expiry is therefore triggered without reloading the page by advancing the
 * browser clock past `expires_in` and having the simulated Gateway reject
 * `POST /auth/refresh` with HTTP 401 during real supported observation fetches.
 *
 * Out of scope for web E2E (verify on native/Jest): Android/iOS `AppState`
 * foreground timers, `SecureStore` hydration/removal, and premature HTTP 401
 * revocation on data endpoints before the Gateway client's refresh window.
 */

test.use({ viewport: { width: 390, height: 844 } });

const email = 'session-expiry-qa@example.test';
const password = 'fixture-password';
const lakeId = '11111111-1111-4111-8111-111111111111';
const observationPath = `/lakes/${lakeId}/observations`;
const initialTime = new Date('2026-12-03T12:00:00Z');
const expiredTime = new Date('2026-12-03T12:05:00Z');

const lake = {
  id: lakeId,
  name: 'Lago Panguipulli (sesión QA)',
  region: 'Los Ríos',
  status: 'active',
  description: 'Ficha sintética para verificar vencimiento de sesión.',
  geom: {},
  created_at: '2026-10-01T00:00:00Z',
  updated_at: '2026-10-01T00:00:00Z',
};

const expiringSession = {
  ...gatewaySession(email),
  access_token: 'e2e-expiring-access-1',
  refresh_token: 'e2e-expiring-refresh-1',
  expires_in: 120,
};

const renewedSession = {
  ...gatewaySession(email),
  access_token: 'e2e-renewed-access-2',
  refresh_token: 'e2e-renewed-refresh-2',
  expires_in: 3600,
};

async function setupExpiringGateway(page: Page) {
  const authCalls: string[] = [];
  const refreshPayloads: unknown[] = [];
  const lakeAuthHeaders: (string | undefined)[] = [];
  const postExpiryLakeAuthHeaders: (string | undefined)[] = [];
  const writes: string[] = [];
  let loginCount = 0;
  let expired = false;

  await page.route(gatewayRoutes.auth, async (route) => {
    const request = route.request();
    const { pathname } = new URL(request.url());
    authCalls.push(pathname);
    expect(request.method()).toBe('POST');

    if (pathname === '/auth/login') {
      expect(request.postDataJSON()).toEqual({ email, password });
      loginCount += 1;
      await route.fulfill({
        json: loginCount === 1 ? expiringSession : renewedSession,
      });
    } else if (pathname === '/auth/refresh') {
      refreshPayloads.push(request.postDataJSON());
      await route.fulfill({
        status: 401,
        json: {
          error: 'Unauthorized',
          message: 'Refresh token expired',
          details: { code: 'INVALID_CREDENTIALS' },
        },
      });
    } else {
      await route.fulfill({
        status: 404,
        json: { error: 'Unexpected auth request' },
      });
    }
  });

  await page.route(gatewayRoutes.data, async (route) => {
    const request = route.request();
    if (request.method() !== 'GET') writes.push(request.url());
    const { pathname } = new URL(request.url());

    if (pathname === '/api/v1/lakes') {
      await route.fulfill({
        json: { items: [lake], page: 1, page_size: 20, total: 1 },
      });
    } else if (pathname === `/api/v1/lakes/${lakeId}`) {
      const authorization = request.headers().authorization;
      lakeAuthHeaders.push(authorization);
      if (expired) postExpiryLakeAuthHeaders.push(authorization);
      await route.fulfill({ json: lake });
    } else if (pathname === `/api/v1/lakes/${lakeId}/stations`) {
      await route.fulfill({ json: [] });
    } else {
      await route.fulfill({ json: { status: 'ok' } });
    }
  });

  return {
    authCalls,
    refreshPayloads,
    lakeAuthHeaders,
    postExpiryLakeAuthHeaders,
    writes,
    markExpired() {
      expired = true;
    },
  };
}

async function expectLoginWithReturnTo(page: Page, expectedReturnTo: string) {
  await expect
    .poll(() => {
      const current = new URL(page.url());
      return {
        pathname: current.pathname,
        returnTo: current.searchParams.get('returnTo'),
      };
    })
    .toEqual({
      pathname: '/login',
      returnTo: expectedReturnTo,
    });
}

async function expectPrivateObservationRemoved(page: Page, draftNote?: string) {
  await expect(
    page.getByRole('button', { name: 'Iniciar sesión', exact: true }),
  ).toBeEnabled();
  await expect(
    page.getByRole('textbox', { name: 'Nota de terreno', exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole('button', { name: 'Guardar borrador local', exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByLabel(`Lago seleccionado: ${lake.name}`, { exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByText('Guardado local · Pendiente de envío', { exact: true }),
  ).toHaveCount(0);
  if (draftNote) {
    await expect(page.getByText(draftNote, { exact: true })).toHaveCount(0);
  }
}

async function submitLogin(page: Page) {
  await page.getByLabel('Correo electrónico', { exact: true }).fill(email);
  await page.getByLabel('Contraseña', { exact: true }).fill(password);
  await page
    .getByRole('button', { name: 'Iniciar sesión', exact: true })
    .click();
}

test('AQU-314: expired session while using a private observation removes private UI, preserves destination, and returns after reauthentication', async ({
  page,
}) => {
  await page.clock.setFixedTime(initialTime);
  const gateway = await setupExpiringGateway(page);
  const draftNote = 'Nota privada previa al vencimiento de sesión';

  await test.step('authenticate into the private observation', async () => {
    await page.goto(observationPath);
    await expectLoginWithReturnTo(page, observationPath);
    await expectPrivateObservationRemoved(page);

    await submitLogin(page);
    await expect(page).toHaveURL(new RegExp(`${observationPath}$`));
    await expect(
      page.getByLabel(`Lago seleccionado: ${lake.name}`, { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole('textbox', { name: 'Nota de terreno', exact: true }),
    ).toBeVisible();
    expect(gateway.authCalls).toEqual(['/auth/login']);
    expect(gateway.lakeAuthHeaders).toContain(
      `Bearer ${expiringSession.access_token}`,
    );

    await page
      .getByRole('textbox', { name: 'Nota de terreno', exact: true })
      .fill(draftNote);
    await page
      .getByRole('button', { name: 'Guardar borrador local', exact: true })
      .click();
    await expect(
      page
        .getByText('Guardado local · Pendiente de envío', { exact: true })
        .filter({ visible: true }),
    ).toBeVisible();
  });

  await test.step('expire session during reconnect refresh rejection and withdraw private content', async () => {
    await page.context().setOffline(true);
    await expect(page.getByText('Sin conexión', { exact: true })).toBeVisible();

    gateway.markExpired();
    await page.clock.setFixedTime(expiredTime);
    await page.context().setOffline(false);
    await expect(page.getByText('Sin conexión', { exact: true })).toHaveCount(
      0,
    );

    await expectLoginWithReturnTo(page, observationPath);
    await expectPrivateObservationRemoved(page, draftNote);
    expect(gateway.authCalls).toEqual(['/auth/login', '/auth/refresh']);
    expect(gateway.refreshPayloads).toEqual([
      { refresh_token: expiringSession.refresh_token },
    ]);
    expect(gateway.postExpiryLakeAuthHeaders).not.toContain(
      `Bearer ${expiringSession.access_token}`,
    );
  });

  await test.step('reauthenticate and return directly to the same private observation', async () => {
    await submitLogin(page);
    await expect(page).toHaveURL(new RegExp(`${observationPath}$`));
    await expect(
      page.getByLabel(`Lago seleccionado: ${lake.name}`, { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole('textbox', { name: 'Nota de terreno', exact: true }),
    ).toBeVisible();
    expect(gateway.authCalls).toEqual([
      '/auth/login',
      '/auth/refresh',
      '/auth/login',
    ]);
    await expect
      .poll(() => gateway.postExpiryLakeAuthHeaders)
      .toContain(`Bearer ${renewedSession.access_token}`);
    expect(gateway.writes).toEqual([]);
  });
});

test('AQU-314: expired session when requesting a private observation from lake detail preserves destination and returns after reauthentication', async ({
  page,
}) => {
  await page.clock.setFixedTime(initialTime);
  const gateway = await setupExpiringGateway(page);

  await test.step('sign in and open the public lake detail before session expiry', async () => {
    await page.goto('/profile');
    await expectLoginWithReturnTo(page, '/profile');
    await submitLogin(page);
    await expect(page).toHaveURL(/\/profile$/);
    await expect(page.getByText(email, { exact: true })).toBeVisible();

    await page.getByRole('tab', { name: 'Catálogo', exact: true }).click();
    await page
      .getByRole('button', {
        name: `Ver detalle de ${lake.name}, ${lake.region}`,
      })
      .click();
    await expect(page).toHaveURL(new RegExp(`/lakes/${lakeId}$`));
    await expect(
      page.getByText(
        `No hay estaciones de monitoreo registradas para ${lake.name}.`,
        { exact: true },
      ),
    ).toBeVisible();
    await expect(
      page.getByRole('button', {
        name: 'Observaciones de terreno',
        exact: true,
      }),
    ).toBeVisible();
    expect(gateway.authCalls).toEqual(['/auth/login']);
  });

  await test.step('advance clock past expiry and request the private observation', async () => {
    gateway.markExpired();
    await page.clock.setFixedTime(expiredTime);
    await page
      .getByRole('button', { name: 'Observaciones de terreno', exact: true })
      .click();

    await expectLoginWithReturnTo(page, observationPath);
    await expectPrivateObservationRemoved(page);
    expect(gateway.authCalls).toEqual(['/auth/login', '/auth/refresh']);
    expect(gateway.refreshPayloads).toEqual([
      { refresh_token: expiringSession.refresh_token },
    ]);
    expect(gateway.postExpiryLakeAuthHeaders).not.toContain(
      `Bearer ${expiringSession.access_token}`,
    );
  });

  await test.step('reauthenticate and arrive at the requested private observation', async () => {
    await submitLogin(page);
    await expect(page).toHaveURL(new RegExp(`${observationPath}$`));
    await expect(
      page.getByLabel(`Lago seleccionado: ${lake.name}`, { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole('textbox', { name: 'Nota de terreno', exact: true }),
    ).toBeVisible();
    expect(gateway.authCalls).toEqual([
      '/auth/login',
      '/auth/refresh',
      '/auth/login',
    ]);
    await expect
      .poll(() => gateway.postExpiryLakeAuthHeaders)
      .toContain(`Bearer ${renewedSession.access_token}`);
    expect(gateway.writes).toEqual([]);
  });
});
