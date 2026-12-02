export const gatewayRoutes = {
  auth: 'https://api.aquabloom.invalid/auth/**',
  data: 'https://api.aquabloom.invalid/api/v1/**',
};

export function gatewaySession(email: string) {
  return {
    access_token: 'e2e-fixture-token',
    refresh_token: 'e2e-fixture-refresh',
    token_type: 'bearer',
    expires_in: 3600,
    mfa_required: false,
    user: {
      id: '33333333-3333-4333-8333-333333333333',
      email,
      app_metadata: { role: 'user', auth_provider: 'aquabloom' },
    },
  };
}
