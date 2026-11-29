import type { Lake } from './types';

export function isEvaluationLake(lake: Pick<Lake, 'name' | 'description'>) {
  return (
    /^EVAL\s*-/i.test(lake.name.trim()) ||
    /\[AQUA-EVAL-[^\]]+\]/i.test(lake.description ?? '')
  );
}
