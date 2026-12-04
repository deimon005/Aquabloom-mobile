import { OfflineCacheMissError } from '../../offline/data/cache';
import { ApiError } from '../../../infrastructure/http/http';
import type { EstimatePoint, EstimateScope } from '../domain/estimate';
import type { ScientificJobStatus, ScientificJobType } from '../domain/job';

export const jobLabels: Record<ScientificJobStatus, string> = {
  pending: 'Pendiente',
  queued: 'En cola',
  running: 'En ejecución',
  completed: 'Completado',
  failed: 'Fallido',
  cancelled: 'Cancelado',
};

export const jobTypeLabels: Record<ScientificJobType, string> = {
  training: 'Entrenamiento',
  modeling: 'Modelado',
  estimation: 'Estimación',
};
export function scopeLabel(scope: EstimateScope) {
  return scope === 'historical_and_satellite_points'
    ? 'Puntos históricos y adquisición satelital'
    : 'Puntos históricos del dataset';
}
export function estimateSourceLabel(source: EstimatePoint['source']) {
  return source === 'satellite_acquisition'
    ? 'Adquisición satelital'
    : 'No informada';
}
export function metadata(value: string | null | undefined) {
  return value?.trim() || 'No informado';
}
export function scientificDate(value: string) {
  return new Date(value).toLocaleString('es-CL', { timeZone: 'UTC' }) + ' UTC';
}
export function hasEstimateCoordinates(estimate: EstimatePoint) {
  return (
    typeof estimate.latitude === 'number' &&
    typeof estimate.longitude === 'number' &&
    Number.isFinite(estimate.latitude) &&
    Number.isFinite(estimate.longitude) &&
    estimate.latitude >= -90 &&
    estimate.latitude <= 90 &&
    estimate.longitude >= -180 &&
    estimate.longitude <= 180
  );
}

export function formatEstimateCoordinates(estimate: EstimatePoint) {
  return hasEstimateCoordinates(estimate)
    ? `${estimate.latitude}, ${estimate.longitude}`
    : 'No informadas';
}

export function canRetryScientific(error: unknown) {
  return !(
    error instanceof ApiError && [401, 403, 404, 422].includes(error.status)
  );
}

export function scientificError(error: unknown) {
  if (error instanceof OfflineCacheMissError) return error.message;
  if (error instanceof ApiError) {
    if (error.status === 401)
      return 'Tu sesión venció. Inicia sesión nuevamente.';
    if (error.status === 403)
      return 'No tienes permiso para consultar estos datos científicos.';
    if (error.status === 422)
      return 'La solicitud científica no es válida. Verifica los identificadores y el contexto de organización.';
    if ([408, 429, 500, 502, 503, 504].includes(error.status))
      return 'Servicio científico temporalmente no disponible. Puedes reintentar.';
    if (error.status === 404)
      return 'No encontramos el resultado o trabajo solicitado.';
  }
  return 'No pudimos consultar los datos científicos. Reintenta; no se muestran resultados inventados.';
}
