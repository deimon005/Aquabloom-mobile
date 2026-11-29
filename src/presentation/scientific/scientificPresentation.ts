import { OfflineCacheMissError } from '../../domain/offline/cache';
import { ApiError } from '../../domain/shared/errors';
import type { ScientificJobStatus } from '../../domain/scientific/jobs';

export const jobLabels: Record<ScientificJobStatus, string> = {
  queued: 'En cola',
  running: 'En ejecución',
  completed: 'Completado',
  failed: 'Fallido',
  cancelled: 'Cancelado',
};
export function metadata(value: string | null | undefined) {
  return value?.trim() || 'No informado';
}
export function scientificDate(value: string) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [year, month, day] = value.split('-');
    return `${day}-${month}-${year} · hora no registrada`;
  }
  return new Date(value).toLocaleString('es-CL', { timeZone: 'UTC' }) + ' UTC';
}
export function scientificError(error: unknown) {
  if (error instanceof OfflineCacheMissError) return error.message;
  if (error instanceof ApiError) {
    if (error.status === 401)
      return 'Tu sesión venció. Inicia sesión nuevamente.';
    if (error.status === 403)
      return 'No tienes permiso para consultar estos datos científicos.';
    if (error.status === 404)
      return 'No encontramos el resultado o trabajo solicitado.';
  }
  return 'No pudimos consultar los datos científicos. Reintenta; no se muestran resultados inventados.';
}
