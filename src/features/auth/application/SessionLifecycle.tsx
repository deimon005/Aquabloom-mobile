import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';
import { authClient } from '../../../infrastructure/auth/authClient';
import { bindSessionLifecycle } from './bindSessionLifecycle';

export function SessionLifecycle() {
  useEffect(() => {
    if (!authClient || Platform.OS === 'web') return;
    return bindSessionLifecycle(authClient.auth, AppState);
  }, []);
  return null;
}
