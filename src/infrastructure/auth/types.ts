import type { AuthChangeEvent as SupabaseAuthChangeEvent } from '@supabase/supabase-js';

export type AuthChangeEvent = SupabaseAuthChangeEvent;

export type AuthUser = {
  id: string;
  email?: string;
  phone?: string;
  app_metadata: Record<string, unknown>;
  user_metadata: Record<string, unknown>;
};

export type AuthSession = {
  access_token: string;
  refresh_token: string;
  token_type: string;
  expires_in: number;
  expires_at?: number;
  user: AuthUser;
};

export type AuthClientError = {
  name?: string;
  message: string;
  status?: number;
  code?: string;
};

export type AuthSubscription = {
  id?: string | symbol;
  unsubscribe: () => void;
};

export type AuthStorage = {
  getItem: (key: string) => Promise<string | null>;
  setItem: (key: string, value: string) => Promise<void>;
  removeItem: (key: string) => Promise<void>;
};

export type SignOutOptions = {
  scope?: 'global' | 'local' | 'others';
};

export type AuthStateChangeCallback = (
  event: AuthChangeEvent,
  session: AuthSession | null,
) => void;

export type AppAuthClient = {
  auth: {
    getSession: () => Promise<{
      data: { session: AuthSession | null };
      error: AuthClientError | null;
    }>;
    signInWithPassword: (credentials: {
      email: string;
      password: string;
      secondFactor?: string;
    }) => Promise<{
      data: { session: AuthSession | null; user: AuthUser | null };
      error: AuthClientError | null;
    }>;
    signOut: (
      options?: SignOutOptions,
    ) => Promise<{ error: AuthClientError | null }>;
    onAuthStateChange: (callback: AuthStateChangeCallback) => {
      data: { subscription: AuthSubscription };
    };
    startAutoRefresh: () => Promise<void>;
    stopAutoRefresh: () => Promise<void>;
  };
};
