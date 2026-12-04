export type ScientificJobType = 'training' | 'modeling' | 'estimation';

export const scientificJobTypes = [
  'training',
  'modeling',
  'estimation',
] as const satisfies readonly ScientificJobType[];

export type ScientificJobStatus =
  'queued' | 'running' | 'completed' | 'failed' | 'cancelled' | 'pending';

export const scientificJobStatuses = [
  'queued',
  'running',
  'completed',
  'failed',
  'cancelled',
  'pending',
] as const satisfies readonly ScientificJobStatus[];

export const activeScientificJobStatuses = [
  'pending',
  'queued',
  'running',
] as const satisfies readonly ScientificJobStatus[];

export function isActiveScientificJobStatus(
  status: ScientificJobStatus,
): boolean {
  return (activeScientificJobStatuses as readonly string[]).includes(status);
}

export type ScientificJob = {
  /** Format: date-time */
  completed_at?: string | null;
  /** Format: date-time */
  created_at?: string;
  error_message?: string | null;
  /** Format: uuid */
  id: string;
  job_type?: ScientificJobType;
  progress?: number | null;
  /** Format: date-time */
  started_at?: string | null;
  /** @enum {string} */
  status: ScientificJobStatus;
  /** Format: date-time */
  updated_at: string | null;
};
