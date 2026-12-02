import {
  getAuthErrorMessage,
  isInvalidSecondFactorError,
  isMfaRequiredError,
} from '../presentation/authErrorMessage';
import { AuthConfigurationError } from '../application/signIn';

it.each([
  [
    new AuthConfigurationError(),
    'El inicio de sesión todavía no está configurado en este dispositivo.',
  ],
  [
    { code: 'invalid_credentials' },
    'El correo o la contraseña son incorrectos.',
  ],
  [
    { code: 'INVALID_CREDENTIALS' },
    'El correo o la contraseña son incorrectos.',
  ],
  [
    { code: 'MFA_REQUIRED', status: 401 },
    'Ingresa tu código de verificación (TOTP o código de recuperación) para continuar.',
  ],
  [
    { code: 'INVALID_SECOND_FACTOR', status: 401 },
    'El código de verificación es incorrecto. Inténtalo nuevamente.',
  ],
  [
    { code: 'MFA_ENROLLMENT_REQUIRED', status: 403 },
    'Tu cuenta requiere configurar la verificación en dos pasos antes de iniciar sesión desde la aplicación móvil.',
  ],
  [
    { code: 'email_not_confirmed' },
    'Confirma tu correo electrónico antes de iniciar sesión.',
  ],
  [
    { status: 429 },
    'Se realizaron demasiados intentos. Espera unos minutos y vuelve a intentarlo.',
  ],
  [
    { code: 'network_error' },
    'No pudimos conectarnos. Revisa tu conexión a internet e inténtalo nuevamente.',
  ],
  [
    { code: 'request_timeout' },
    'No pudimos conectarnos. Revisa tu conexión a internet e inténtalo nuevamente.',
  ],
  [
    new TypeError('Network request failed'),
    'No pudimos conectarnos. Revisa tu conexión a internet e inténtalo nuevamente.',
  ],
  [
    new Error('internal detail'),
    'No se pudo iniciar sesión. Inténtalo nuevamente.',
  ],
])('returns a safe user-facing message for %#', (failure, expected) => {
  expect(getAuthErrorMessage(failure)).toBe(expected);
});

it('detects MFA challenge and invalid second-factor errors regardless of case', () => {
  expect(isMfaRequiredError({ code: 'MFA_REQUIRED' })).toBe(true);
  expect(isMfaRequiredError({ code: 'mfa_required' })).toBe(true);
  expect(isMfaRequiredError({ code: 'invalid_credentials' })).toBe(false);

  expect(isInvalidSecondFactorError({ code: 'INVALID_SECOND_FACTOR' })).toBe(
    true,
  );
  expect(isInvalidSecondFactorError({ code: 'invalid_second_factor' })).toBe(
    true,
  );
  expect(isInvalidSecondFactorError({ code: 'MFA_REQUIRED' })).toBe(false);
});
