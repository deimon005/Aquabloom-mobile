import type { Lake } from './types';

export function isEvaluationLake(lake: Pick<Lake, 'name' | 'description'>) {
  const name = lake.name.trim();
  const description = (lake.description ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  return (
    /^(?:EVAL|Demo APK)\s*-/i.test(name) ||
    /\[AQUA-EVAL-/i.test(description) ||
    /lago sintetico.*demo de la APK/i.test(description)
  );
}
