import type { AppServices } from '../application/shared/AppServices';
import { env, environment } from './config';
import {
  authClient,
  mfaClient,
  sessionRefresh,
  signInWithPassword,
  signUpWithPassword,
  signOutAndClearCache,
} from './auth';
import { setCatalogIdentity } from './catalogCache';
import { catalogQueries } from './lakes';
import { scientificQueries } from './scientific';
import { demoEnabled, scientificApiEnabled } from './scientificSource';
import * as observations from './observations';
import { healthConfigured, loadHealth } from './health';
import { subscribeConnectivity } from './connectivity';
export function createAppServices(): AppServices {
  return {
    config: {
      authProvider: env.authProvider,
      registrationEnabled: env.authProvider !== 'aquabloom',
      apiUrl: env.apiUrl,
      environmentValid: environment.success,
      scientificApiEnabled,
      demoEnabled,
    },
    auth: {
      client: authClient,
      mfa: mfaClient,
      sessionRefresh,
      signInWithPassword,
      signUpWithPassword,
      signOutAndClearCache,
      setCatalogIdentity,
    },
    catalogQueries,
    scientificQueries,
    observations,
    health: { configured: healthConfigured, loadHealth },
    subscribeConnectivity,
  };
}
