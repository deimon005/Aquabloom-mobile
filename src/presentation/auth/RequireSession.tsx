import type { PropsWithChildren } from 'react';
import { Redirect } from 'expo-router';
import { useCurrentUser } from './useCurrentUser';
import { AsyncState } from '../shared/components/AsyncState';
import { Screen } from '../shared/components/Screen';

export function RequireSession({
  children,
  returnTo = '/profile',
}: PropsWithChildren<{ returnTo?: string }>) {
  const { user, status, error, retry, mfaRequired } = useCurrentUser();
  if (status === 'loading')
    return (
      <Screen title="Tu cuenta">
        <AsyncState kind="loading" message="Cargando sesión…" />
      </Screen>
    );
  if (status === 'error')
    return (
      <Screen title="Tu cuenta">
        <AsyncState
          kind="error"
          message={error ?? 'No pudimos cargar tu sesión.'}
          onRetry={retry}
        />
      </Screen>
    );
  if (mfaRequired)
    return <Redirect href={{ pathname: '/mfa', params: { returnTo } }} />;
  if (!user)
    return <Redirect href={{ pathname: '/login', params: { returnTo } }} />;
  return children;
}
