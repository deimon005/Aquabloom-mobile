import { androidQa } from '../../config/androidQa';
import { androidQaFetch } from './androidQaFetch';
import { env } from '../../config/env';
import { createHttpClient } from './http';
import { authClient } from '../auth/authClient';

export const api = env.apiUrl
  ? createHttpClient(
      env.apiUrl,
      async () => {
        const result = await authClient?.auth.getSession();
        return result?.data.session?.access_token ?? null;
      },
      androidQa ? androidQaFetch : undefined,
    )
  : null;
