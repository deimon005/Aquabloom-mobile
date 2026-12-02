import {
  authClient,
  type AppAuthClient,
} from '../../../infrastructure/auth/authClient';
import type { LoginCredentials } from '../domain/loginSchema';

type SignInClient = {
  auth: Pick<AppAuthClient['auth'], 'signInWithPassword'>;
};

export class AuthConfigurationError extends Error {
  constructor() {
    super('La autenticación no está configurada.');
    this.name = 'AuthConfigurationError';
  }
}

export async function signInWithPassword(
  credentials: LoginCredentials,
  client: SignInClient | null = authClient,
) {
  if (!client) throw new AuthConfigurationError();

  const secondFactor = credentials.secondFactor?.trim();
  const { error } = await client.auth.signInWithPassword({
    email: credentials.email,
    password: credentials.password,
    ...(secondFactor ? { secondFactor } : {}),
  });

  if (error) throw error;
}
