import { createClient } from '@supabase/supabase-js';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import { AuthProvider, useCurrentUser } from '../application/AuthProvider';
import { LoginForm } from '../presentation/LoginForm';
import { ProfileScreen } from '../presentation/ProfileScreen';
import { signInWithPassword } from '../application/signIn';
import { sessionFor } from './authFixture';
import { createGatewayAuthClient } from '../../../infrastructure/auth/gatewayAuth';
import type { AppAuthClient } from '../../../infrastructure/auth/authClient';

jest.mock('../../../infrastructure/auth/authClient', () => ({
  authClient: null,
}));
jest.mock('expo-router', () => ({
  Link: jest.requireActual('react-native').Text,
}));

function gatewaySessionPayload(
  email = 'jose@example.com',
  overrides: Partial<{
    access_token: string;
    refresh_token: string;
    expires_in: number;
    mfa_required: boolean;
  }> = {},
) {
  return {
    access_token: overrides.access_token ?? 'gateway-access-token',
    token_type: 'bearer',
    expires_in: overrides.expires_in ?? 3600,
    refresh_token: overrides.refresh_token ?? 'gateway-refresh-token',
    mfa_required: overrides.mfa_required ?? false,
    user: {
      id: '33333333-3333-4333-8333-333333333333',
      email,
      app_metadata: {
        role: 'researcher',
        auth_provider: 'gateway',
      },
    },
  };
}

function gatewayIntegrationClient() {
  const transport = jest.fn(
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === 'https://gateway.example.com/auth/login') {
        const body = JSON.parse(String(init?.body ?? '{}'));
        return new Response(JSON.stringify(gatewaySessionPayload(body.email)), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url === 'https://gateway.example.com/auth/logout') {
        return new Response(null, { status: 204 });
      }
      throw new Error('Unexpected gateway auth request: ' + url);
    },
  );
  const client = createGatewayAuthClient({
    baseUrl: 'https://gateway.example.com/api/v1',
    persistSession: false,
    fetcher: transport,
  });
  return { client, transport };
}

function supabaseIntegrationClient() {
  const session = sessionFor();
  const transport = jest.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes('/token?grant_type=password')) {
      return new Response(JSON.stringify(session), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (url.includes('/logout?scope=local')) {
      return new Response('{}', { status: 200 });
    }
    throw new Error('Unexpected auth request: ' + url);
  });
  const client = createClient(
    'https://auth.example.com',
    'sb_publishable_test',
    {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
      global: { fetch: transport },
    },
  );
  return { client, transport };
}

async function setup(client: AppAuthClient) {
  const cache = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { gcTime: 0 },
    },
  });
  function Flow() {
    const { user } = useCurrentUser();
    return user ? (
      <ProfileScreen />
    ) : (
      <LoginForm
        onSubmit={(credentials) => signInWithPassword(credentials, client)}
      />
    );
  }
  const view = await render(
    <QueryClientProvider client={cache}>
      <AuthProvider client={client}>
        <Flow />
      </AuthProvider>
    </QueryClientProvider>,
  );
  await screen.findByText('Iniciar sesión');
  return { client, cache, view };
}

async function login() {
  await fireEvent.changeText(
    screen.getByLabelText('Correo electrónico'),
    'jose@example.com',
  );
  await fireEvent.changeText(
    screen.getByLabelText('Contraseña'),
    'test-password',
  );
  await fireEvent.press(screen.getByText('Iniciar sesión'));
}

it('integrates gateway login, profile display, and logout with cache cleanup', async () => {
  const { client, transport } = gatewayIntegrationClient();
  const { cache, view } = await setup(client);
  await login();
  expect(await screen.findByText('jose@example.com')).toBeTruthy();
  expect(screen.getByText('Tu cuenta')).toBeTruthy();
  expect(screen.queryByText('gateway-access-token')).toBeNull();
  expect(screen.queryByText('gateway-refresh-token')).toBeNull();
  expect((await client.auth.getSession()).data.session?.user.id).toBe(
    '33333333-3333-4333-8333-333333333333',
  );
  cache.setQueryData(['lakes', 'private'], { name: 'cached lake' });
  await fireEvent.press(screen.getByText('Cerrar sesión'));
  await screen.findByText('Iniciar sesión');
  expect(screen.queryByText('jose@example.com')).toBeNull();
  expect((await client.auth.getSession()).data.session).toBeNull();
  expect(cache.getQueryCache().getAll()).toHaveLength(0);
  expect(transport.mock.calls.map(([url]) => String(url))).toEqual([
    'https://gateway.example.com/auth/login',
    'https://gateway.example.com/auth/logout',
  ]);
  await view.unmount();
});

it('completes gateway MFA second-factor login end to end in LoginForm', async () => {
  const { client, transport } = gatewayIntegrationClient();
  transport.mockResolvedValueOnce(
    new Response(
      JSON.stringify({
        error: 'Unauthorized',
        message: 'Second factor is required.',
        details: { code: 'MFA_REQUIRED' },
        correlation_id: 'corr-1',
      }),
      { status: 401, headers: { 'Content-Type': 'application/json' } },
    ),
  );
  transport.mockResolvedValueOnce(
    new Response(
      JSON.stringify({
        error: 'Unauthorized',
        message: 'Invalid second factor.',
        details: { code: 'INVALID_SECOND_FACTOR' },
        correlation_id: 'corr-2',
      }),
      { status: 401, headers: { 'Content-Type': 'application/json' } },
    ),
  );

  const { view } = await setup(client);
  await login();
  expect(
    await screen.findByText(
      'Ingresa tu código de verificación (TOTP o código de recuperación) para continuar.',
    ),
  ).toBeTruthy();

  await fireEvent.changeText(
    screen.getByLabelText('Código de verificación'),
    '000000',
  );
  await fireEvent.press(screen.getByText('Iniciar sesión'));
  expect(
    await screen.findByText(
      'El código de verificación es incorrecto. Inténtalo nuevamente.',
    ),
  ).toBeTruthy();

  await fireEvent.changeText(
    screen.getByLabelText('Código de verificación'),
    '654321',
  );
  await fireEvent.press(screen.getByText('Iniciar sesión'));
  expect(await screen.findByText('jose@example.com')).toBeTruthy();
  expect(JSON.parse(String(transport.mock.calls[2][1]?.body))).toEqual({
    email: 'jose@example.com',
    password: 'test-password',
    second_factor: '654321',
  });
  await view.unmount();
});

it('shows a gateway authentication failure without creating a session', async () => {
  const { client, transport } = gatewayIntegrationClient();
  transport.mockResolvedValueOnce(
    new Response(
      JSON.stringify({
        error: 'Unauthorized',
        message: 'Invalid email or password.',
        details: { code: 'INVALID_CREDENTIALS' },
        correlation_id: 'corr-3',
      }),
      { status: 401, headers: { 'Content-Type': 'application/json' } },
    ),
  );
  const { view } = await setup(client);
  await login();
  expect(
    await screen.findByText('El correo o la contraseña son incorrectos.'),
  ).toBeTruthy();
  expect(screen.queryByText('Cerrar sesión')).toBeNull();
  expect((await client.auth.getSession()).data.session).toBeNull();
  await view.unmount();
});

it('integrates login, Supabase auth events, profile and logout with cache cleanup', async () => {
  const { client, transport } = supabaseIntegrationClient();
  const { cache, view } = await setup(client);
  await login();
  expect(await screen.findByText('jose@example.com')).toBeTruthy();
  expect((await client.auth.getSession()).data.session?.user.id).toBe('jose');
  cache.setQueryData(['lakes', 'private'], { name: 'cached lake' });
  await fireEvent.press(screen.getByText('Cerrar sesión'));
  await screen.findByText('Iniciar sesión');
  expect(screen.queryByText('jose@example.com')).toBeNull();
  expect((await client.auth.getSession()).data.session).toBeNull();
  expect(cache.getQueryCache().getAll()).toHaveLength(0);
  expect(transport.mock.calls.map(([url]) => String(url))).toEqual([
    'https://auth.example.com/auth/v1/token?grant_type=password',
    'https://auth.example.com/auth/v1/logout?scope=local',
  ]);
  await view.unmount();
});

it('shows a Supabase authentication failure without creating a session or showing the profile', async () => {
  const { client, transport } = supabaseIntegrationClient();
  transport.mockResolvedValueOnce(
    new Response(
      JSON.stringify({
        error_code: 'invalid_credentials',
        msg: 'Invalid login credentials',
      }),
      { status: 400, headers: { 'Content-Type': 'application/json' } },
    ),
  );
  const { view } = await setup(client);
  await login();
  expect(
    await screen.findByText('El correo o la contraseña son incorrectos.'),
  ).toBeTruthy();
  expect(screen.queryByText('Cerrar sesión')).toBeNull();
  expect((await client.auth.getSession()).data.session).toBeNull();
  await view.unmount();
});

it('handles a logout event initiated outside the profile', async () => {
  const { client } = gatewayIntegrationClient();
  const { cache, view } = await setup(client);
  await login();
  await screen.findByText('jose@example.com');
  cache.setQueryData(['private'], 'private value');
  await act(async () => {
    await client.auth.signOut({ scope: 'local' });
  });
  await waitFor(() => expect(screen.getByText('Iniciar sesión')).toBeTruthy());
  expect(cache.getQueryData(['private'])).toBeUndefined();
  expect(screen.queryByText('Cerrar sesión')).toBeNull();
  await view.unmount();
});
