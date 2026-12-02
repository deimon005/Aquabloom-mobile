import { listFieldLakes } from '../application/listFieldLakes';
import { isEvaluationLake } from '../domain/fieldCatalog';
import { lake } from './fixtures';
import type { LakeFilters, LakeListResponse } from '../domain/types';

const field = (index: number) => ({ ...lake, id: `lake-${index}` });
const evaluation = { ...field(0), name: 'EVAL - Lago Panguipulli' };

it('excludes evaluation and APK demos before calculating totals and UI pages', async () => {
  const read = jest.fn(async ({ page = 1 }: LakeFilters) => ({
    items:
      page === 1
        ? [evaluation, { ...field(1), name: 'Demo APK - Laguna Norte' }]
        : [field(2), field(3)],
    page,
    page_size: 2,
    total: 4,
  }));
  await expect(
    listFieldLakes(read, { page: 1, page_size: 2, region: 'Los Ríos' }),
  ).resolves.toMatchObject({ items: [field(2), field(3)], total: 2, page: 1 });
  expect(read.mock.calls.map(([filters]) => filters.page)).toEqual([1, 2]);
  expect(
    read.mock.calls.every(([filters]) => filters.region === 'Los Ríos'),
  ).toBe(true);
  await expect(
    listFieldLakes(read, { page: 2, page_size: 2 }),
  ).resolves.toMatchObject({ items: [], total: 2, page: 2 });
});

it.each([
  { ...field(1), name: 'Demo APK - Laguna Sur' },
  { ...field(1), description: '[AQUA-EVAL-42] Registro de evaluación' },
  { ...field(1), description: 'Lago SINTÉTICO para la demo de la APK.' },
  evaluation,
])(
  'recognizes explicit evaluation provenance: $name / $description',
  (record) => {
    expect(isEvaluationLake(record)).toBe(true);
  },
);

it('keeps normal records without guessing from a generic name or missing metadata', async () => {
  const record = { ...field(1), name: 'Lago Demostración', description: null };
  expect(isEvaluationLake(record)).toBe(false);
  await expect(
    listFieldLakes(async () => ({
      items: [record],
      page: 1,
      page_size: 20,
      total: 1,
    })),
  ).resolves.toMatchObject({ items: [record], total: 1 });
});

it('returns an empty real catalog without inventing replacements', async () => {
  await expect(
    listFieldLakes(async () => ({
      items: [evaluation],
      page: 1,
      page_size: 20,
      total: 1,
    })),
  ).resolves.toMatchObject({ items: [], total: 0 });
});

it.each([
  'duplicate',
  'changed-total',
  'wrong-page',
  'incomplete',
  'over-limit',
])('rejects an inconsistent or unbounded snapshot: %s', async (scenario) => {
  const read = jest.fn(
    async ({ page = 1 }: LakeFilters): Promise<LakeListResponse> => {
      if (scenario === 'over-limit')
        return { items: [], page, page_size: 2, total: 1001 };
      if (scenario === 'incomplete')
        return { items: [field(1)], page, page_size: 2, total: 4 };
      return {
        items:
          page === 1
            ? [field(1), field(2)]
            : [field(scenario === 'duplicate' ? 1 : 3), field(4)],
        page: scenario === 'wrong-page' ? 2 : page,
        page_size: 2,
        total: scenario === 'changed-total' && page === 2 ? 5 : 4,
      };
    },
  );
  await expect(listFieldLakes(read)).rejects.toThrow();
  expect(read.mock.calls.length).toBeLessThanOrEqual(2);
});

it('does not query after cancellation or turn authorization failures into data', async () => {
  const controller = new AbortController();
  controller.abort();
  const read = jest.fn();
  await expect(listFieldLakes(read, {}, controller.signal)).rejects.toThrow(
    'cancelada',
  );
  expect(read).not.toHaveBeenCalled();
  const failure = new Error('Unauthorized');
  await expect(
    listFieldLakes(async () => {
      throw failure;
    }),
  ).rejects.toBe(failure);
});
