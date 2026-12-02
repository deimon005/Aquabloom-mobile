import { AuthConfigurationError } from '../application/signIn';

type AuthFailure = {
  code?: unknown;
  message?: unknown;
  status?: unknown;
};

const readFailure = (error: unknown): AuthFailure =>
  typeof error === 'object' && error !== null ? error : {};

const readCode = (error: unknown) => {
  const failure = readFailure(error);
  return typeof failure.code === 'string' ? failure.code.trim() : '';
};

export function isMfaRequiredError(error: unknown) {
  return readCode(error).toUpperCase() === 'MFA_REQUIRED';
}

export function isInvalidSecondFactorError(error: unknown) {
  return readCode(error).toUpperCase() === 'INVALID_SECOND_FACTOR';
}

export function getAuthErrorMessage(error: unknown) {
  if (error instanceof AuthConfigurationError) {
    return 'El inicio de sesión todavía no está configurado en este dispositivo.';
  }

  const failure = readFailure(error);
  const code = readCode(error).toLowerCase();
  const message =
    typeof failure.message === 'string' ? failure.message.toLowerCase() : '';

  if (code === 'mfa_required') {
    return 'Ingresa tu código de verificación (TOTP o código de recuperación) para continuar.';
  }

  if (code === 'mfa_enrollment_required') {
    return 'Tu cuenta requiere configurar la verificación en dos pasos antes de iniciar sesión desde la aplicación móvil.';
  }

  if (code === 'invalid_second_factor') {
    return 'El código de verificación es incorrecto. Inténtalo nuevamente.';
  }

  if (
    code === 'invalid_credentials' ||
    message.includes('invalid login') ||
    message.includes('invalid credentials') ||
    message.includes('credenciales inválidas') ||
    message.includes('credenciales incorrectas')
  ) {
    return 'El correo o la contraseña son incorrectos.';
  }

  if (
    code === 'email_not_confirmed' ||
    message.includes('email not confirmed')
  ) {
    return 'Confirma tu correo electrónico antes de iniciar sesión.';
  }

  if (
    failure.status === 429 ||
    code.includes('rate_limit') ||
    message.includes('too many requests')
  ) {
    return 'Se realizaron demasiados intentos. Espera unos minutos y vuelve a intentarlo.';
  }

  if (
    code === 'network_error' ||
    code === 'request_timeout' ||
    error instanceof TypeError ||
    message.includes('network request failed') ||
    message.includes('failed to fetch')
  ) {
    return 'No pudimos conectarnos. Revisa tu conexión a internet e inténtalo nuevamente.';
  }

  return 'No se pudo iniciar sesión. Inténtalo nuevamente.';
}
