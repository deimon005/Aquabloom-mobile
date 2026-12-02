import { parseEnv } from '../env';
it.each(['', 'https://api-aquabloom-sur.inf.uct.cl/'])(
  'uses the deployed gateway when the API URL is %j',
  (apiUrl) => {
    expect(parseEnv({ apiUrl, supabaseUrl: '' })).toMatchObject({
      success: true,
      data: { apiUrl: 'https://api-aquabloom-sur.inf.uct.cl/api/v1' },
    });
  },
);

it('uses gateway authentication on the deployed gateway', () => {
  expect(
    parseEnv({
      apiUrl: 'https://api-aquabloom-sur.inf.uct.cl/api/v1/',
      supabaseUrl: 'https://example.supabase.co',
      supabaseKey: 'sb_publishable_test',
    }),
  ).toMatchObject({
    success: true,
    data: {
      apiUrl: 'https://api-aquabloom-sur.inf.uct.cl/api/v1',
      supabaseUrl: undefined,
      supabaseKey: undefined,
    },
  });
});
it('rejects malformed API URLs', () => {
  expect(parseEnv({ apiUrl: 'not-a-url' }).success).toBe(false);
});

it('normalizes blank configuration and surrounding whitespace', () => {
  expect(
    parseEnv({
      apiUrl: ' https://example.com/api/v1 ',
      supabaseUrl: ' ',
      supabaseKey: ' ',
    }),
  ).toMatchObject({
    success: true,
    data: {
      apiUrl: 'https://example.com/api/v1',
      supabaseUrl: undefined,
      supabaseKey: undefined,
    },
  });
});

it.each([
  { supabaseUrl: 'https://example.supabase.co' },
  { supabaseKey: 'sb_publishable_test' },
])('rejects incomplete Supabase configuration: %j', (input) => {
  expect(parseEnv(input).success).toBe(false);
});

it('accepts a complete public Supabase configuration', () => {
  expect(
    parseEnv({
      apiUrl: 'https://api.example.com',
      supabaseUrl: 'https://example.supabase.co',
      supabaseKey: 'sb_publishable_test',
    }),
  ).toMatchObject({
    success: true,
    data: {
      apiUrl: 'https://api.example.com',
      supabaseUrl: 'https://example.supabase.co',
      supabaseKey: 'sb_publishable_test',
    },
  });
});

it('preserves an alternate API URL used to scope existing offline data', () => {
  const apiUrl = 'https://staging.example.com/api/v1/';
  expect(parseEnv({ apiUrl })).toMatchObject({
    success: true,
    data: { apiUrl },
  });
});

it.each([
  'https://user:password@example.com/api/v1',
  'https://example.com/api/v1?token=example',
  'https://example.com/api/v1#health',
])('rejects an unsafe or ambiguous API base: %s', (apiUrl) => {
  expect(parseEnv({ apiUrl }).success).toBe(false);
});
