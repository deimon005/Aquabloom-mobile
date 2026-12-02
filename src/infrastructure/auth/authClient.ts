import 'react-native-url-polyfill/auto';
import { Platform } from 'react-native';
import { androidQa } from '../../config/androidQa';
import { env } from '../../config/env';
import { createGatewayAuthClient } from './gatewayAuth';
import { sessionStorage } from './sessionStorage';
import { supabase } from './supabase';
import type { AppAuthClient } from './types';

export type AuthMode = 'gateway' | 'supabase' | 'unconfigured';

export function resolveAuthMode(
  config: {
    apiUrl?: string;
    supabaseUrl?: string;
    supabaseKey?: string;
  },
  isAndroidQa: boolean,
): AuthMode {
  if (isAndroidQa || (config.supabaseUrl && config.supabaseKey)) {
    return 'supabase';
  }
  if (config.apiUrl) {
    return 'gateway';
  }
  return 'unconfigured';
}

export const authMode: AuthMode = resolveAuthMode(env, androidQa);

export const authClient: AppAuthClient | null =
  authMode === 'supabase'
    ? supabase
    : authMode === 'gateway' && env.apiUrl
      ? createGatewayAuthClient({
          baseUrl: env.apiUrl,
          storage: sessionStorage,
          persistSession: Platform.OS !== 'web',
        })
      : null;

export type {
  AppAuthClient,
  AuthChangeEvent,
  AuthClientError,
  AuthSession,
  AuthStateChangeCallback,
  AuthStorage,
  AuthSubscription,
  AuthUser,
  SignOutOptions,
} from './types';
