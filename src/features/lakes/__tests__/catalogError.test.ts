import { ApiError } from '../../../infrastructure/http/http';
import { OfflineCacheMissError } from '../../offline/data/cache';
import { InvalidLakeFilterError } from '../application/lakeFilters';
import { catalogError } from '../presentation/catalogError';

it.each([
  [401, 'Tu sesión venció. Inicia sesión nuevamente.'],
  [403, 'No tienes permiso para consultar el lago.'],
  [404, 'No encontramos el lago.'],
  [422, 'Los parámetros para consultar el lago no son válidos.'],
  [
    500,
    'No pudimos cargar el lago. Revisa tu conexión e inténtalo nuevamente.',
  ],
])('presents HTTP %i without exposing the error body', (status, message) => {
  expect(
    catalogError(new ApiError(status, 'diagnóstico interno'), 'el lago'),
  ).toBe(message);
});

it('preserves the recovery guidance when there is no offline copy', () => {
  const error = new OfflineCacheMissError();
  expect(catalogError(error, 'el lago')).toBe(error.message);
});

it('surfaces local filter validation guidance', () => {
  const error = new InvalidLakeFilterError();
  expect(catalogError(error, 'el catálogo')).toBe(error.message);
});
