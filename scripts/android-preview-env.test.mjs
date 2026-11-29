import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';

const env = {
  EAS_BUILD_PLATFORM: 'android',
  EAS_BUILD_PROFILE: 'preview',
  EXPO_PUBLIC_API_URL: 'https://gateway.example.test/api/v1',
  EXPO_PUBLIC_SUPABASE_URL: 'https://auth.example.test',
  EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test',
  EXPO_PUBLIC_AQUABLOOM_QA: '',
};

function check(overrides = {}) {
  return spawnSync(
    process.execPath,
    ['scripts/check-android-preview-env.mjs'],
    {
      cwd: new URL('../', import.meta.url),
      env: { ...process.env, ...env, ...overrides },
      encoding: 'utf8',
      timeout: 10_000,
    },
  );
}

function legacyKey(role) {
  const encode = (part) =>
    Buffer.from(JSON.stringify(part)).toString('base64url');
  return `${encode({ alg: 'HS256' })}.${encode({ role })}.test_signature`;
}

test('Android preview accepts public HTTPS configuration and legacy anon keys', () => {
  assert.equal(check().status, 0);
  assert.equal(
    check({ EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: legacyKey('anon') }).status,
    0,
  );
});

test('Android preview fails on missing or unsafe configuration without printing submitted values', () => {
  for (const [name, value] of [
    ['EXPO_PUBLIC_API_URL', 'http://gateway.example.test'],
    ['EXPO_PUBLIC_API_URL', 'https://internal:password@gateway.example.test'],
    ['EXPO_PUBLIC_SUPABASE_URL', 'http://auth.example.test'],
    ['EXPO_PUBLIC_SUPABASE_URL', ''],
    ['EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'sb_secret_test-only'],
    ['EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY', legacyKey('service_role')],
  ]) {
    const result = check({ [name]: value });
    assert.equal(result.status, 1, name);
    assert.ok(result.stderr.includes(name));
    if (value) assert.ok(!(result.stderr + result.stdout).includes(value));
  }
  assert.equal(check({ EXPO_PUBLIC_AQUABLOOM_QA: '1' }).status, 1);
});

test('Android QA can still build without integration credentials', () => {
  const result = check({
    EAS_BUILD_PROFILE: 'android-qa',
    EXPO_PUBLIC_API_URL: '',
    EXPO_PUBLIC_SUPABASE_URL: '',
    EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: '',
    EXPO_PUBLIC_AQUABLOOM_QA: '1',
  });
  assert.equal(result.status, 0, result.stderr);
});
