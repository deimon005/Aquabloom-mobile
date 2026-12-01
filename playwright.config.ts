import { defineConfig } from '@playwright/test';
import { resolve } from 'node:path';

const evidence = process.env.JOSE_TEST_OUTPUT;

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  reporter: evidence
    ? [
        ['list'],
        ['json', { outputFile: resolve(evidence, 'e2e.json') }],
        [
          'html',
          {
            outputFolder: resolve(evidence, 'playwright-report'),
            open: 'never',
          },
        ],
      ]
    : 'list',
  outputDir: evidence ? resolve(evidence, 'e2e-artifacts') : 'test-results',
  use: {
    baseURL: 'http://localhost:8091',
    trace: evidence ? 'on' : 'retain-on-failure',
    video: evidence ? 'on' : 'off',
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: 'pnpm exec expo start --web --port 8091 --max-workers 2',
    url: 'http://localhost:8091',
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      CI: '1',
      EXPO_NO_DOTENV: '1',
      EXPO_PUBLIC_API_URL: 'https://api.aquabloom.invalid',
      EXPO_PUBLIC_AUTH_PROVIDER: 'supabase',
      EXPO_PUBLIC_DEMO_ENABLED: 'true',
      EXPO_PUBLIC_SUPABASE_URL: 'https://auth.aquabloom.invalid',
      EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_e2e_fixture',
    },
  },
});
