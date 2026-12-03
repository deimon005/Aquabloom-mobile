import { expect, test } from '@playwright/test';
import { gatewayRoutes, gatewaySession } from './gatewayFixture';

const email = 'session-qa@example.test';
const password = 'fixture-password';
const session = gatewaySession(email);

test('AQU-313: web login, memory-only session, and explicit logout', async ({
  page,
}) => {
  const authCalls: string[] = [];
  await page.route(gatewayRoutes.data, (route) =>
    route.fulfill({ json: { status: 'ok' } }),
  );
  await page.route(gatewayRoutes.auth, async (route) => {
    const request = route.request();
    const { pathname } = new URL(request.url());
    authCalls.push(pathname);
    expect(request.method()).toBe('POST');

    if (pathname === '/auth/login') {
      expect(request.postDataJSON()).toEqual({ email, password });
      await route.fulfill({ json: session });
    } else if (pathname === '/auth/logout') {
      expect(request.headers().authorization).toBe(
        `Bearer ${session.access_token}`,
      );
      await route.fulfill({ status: 204 });
    } else {
      await route.fulfill({
        status: 404,
        json: { error: 'Unexpected request' },
      });
    }
  });

  const signIn = page.getByRole('button', {
    name: 'Iniciar sesión',
    exact: true,
  });
  const signOut = page.getByRole('button', {
    name: 'Cerrar sesión',
    exact: true,
  });
  const account = page.getByText(email, { exact: true });

  async function expectSignedOut() {
    await expect(page).toHaveURL(/\/login\?returnTo=/);
    await expect(signIn).toBeEnabled();
    await expect(account).toHaveCount(0);
  }

  async function signInFromProfile() {
    await page.getByLabel('Correo electrónico', { exact: true }).fill(email);
    await page.getByLabel('Contraseña', { exact: true }).fill(password);
    await signIn.click();
    await expect(page).toHaveURL(/\/profile$/);
    await expect(account).toBeVisible();
    await expect(signOut).toBeEnabled();
  }

  await test.step('sign in through the private profile', async () => {
    await page.goto('/profile');
    await expectSignedOut();
    await signInFromProfile();
    expect(authCalls).toEqual(['/auth/login']);
  });

  await test.step('require login after a full web reload', async () => {
    await page.reload();
    await expectSignedOut();
    expect(authCalls).toEqual(['/auth/login']);
  });

  await test.step('revoke the session and keep the profile private', async () => {
    await signInFromProfile();
    await signOut.click();
    await expectSignedOut();
    await page.goto('/profile');
    await expectSignedOut();
    expect(authCalls).toEqual(['/auth/login', '/auth/login', '/auth/logout']);
  });
});
