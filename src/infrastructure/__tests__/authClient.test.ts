describe('authClient mode selection', () => {
  afterEach(() => {
    jest.dontMock('../../config/env');
    jest.dontMock('../../config/androidQa');
    jest.dontMock('../auth/supabase');
  });

  it('defaults to gateway mode when apiUrl is present without legacy Supabase or androidQa', () => {
    jest.isolateModules(() => {
      jest.doMock('../../config/androidQa', () => ({ androidQa: false }));
      jest.doMock('../../config/env', () => ({
        env: { apiUrl: 'https://api-aquabloom-sur.inf.uct.cl/api/v1' },
      }));
      jest.doMock('../auth/supabase', () => ({ supabase: null }));

      const { authClient, authMode } =
        jest.requireActual<typeof import('../auth/authClient')>(
          '../auth/authClient',
        );

      expect(authMode).toBe('gateway');
      expect(authClient).not.toBeNull();
    });
  });

  it('uses legacy Supabase when an explicit Supabase pair is configured', () => {
    jest.isolateModules(() => {
      const legacySupabase = { auth: { getSession: jest.fn() } };
      jest.doMock('../../config/androidQa', () => ({ androidQa: false }));
      jest.doMock('../../config/env', () => ({
        env: {
          apiUrl: 'https://api.aquabloom.invalid',
          supabaseUrl: 'https://auth.aquabloom.invalid',
          supabaseKey: 'sb_publishable_test',
        },
      }));
      jest.doMock('../auth/supabase', () => ({ supabase: legacySupabase }));

      const { authClient, authMode } =
        jest.requireActual<typeof import('../auth/authClient')>(
          '../auth/authClient',
        );

      expect(authMode).toBe('supabase');
      expect(authClient).toBe(legacySupabase);
    });
  });

  it('uses Supabase fixture client in androidQa mode', () => {
    jest.isolateModules(() => {
      const qaSupabase = { auth: { getSession: jest.fn() } };
      jest.doMock('../../config/androidQa', () => ({ androidQa: true }));
      jest.doMock('../../config/env', () => ({
        env: {
          apiUrl: 'https://api.aquabloom.invalid',
          supabaseUrl: 'https://auth.aquabloom.invalid',
          supabaseKey: 'sb_publishable_aquabloom_qa',
        },
      }));
      jest.doMock('../auth/supabase', () => ({ supabase: qaSupabase }));

      const { authClient, authMode } =
        jest.requireActual<typeof import('../auth/authClient')>(
          '../auth/authClient',
        );

      expect(authMode).toBe('supabase');
      expect(authClient).toBe(qaSupabase);
    });
  });

  it('returns null when neither gateway apiUrl nor Supabase is configured', () => {
    jest.isolateModules(() => {
      jest.doMock('../../config/androidQa', () => ({ androidQa: false }));
      jest.doMock('../../config/env', () => ({ env: {} }));
      jest.doMock('../auth/supabase', () => ({ supabase: null }));

      const { authClient, authMode } =
        jest.requireActual<typeof import('../auth/authClient')>(
          '../auth/authClient',
        );

      expect(authMode).toBe('unconfigured');
      expect(authClient).toBeNull();
    });
  });
});
