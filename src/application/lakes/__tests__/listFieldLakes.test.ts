import { listFieldLakes } from '../listFieldLakes';
import type { Lake } from '../../../domain/lakes/types';

const field = (id: string): Lake => ({
  id,
  name: `Lago ${id}`,
  region: 'Los Ríos',
  status: 'active',
  description: 'Catálogo real DGA',
});
const evaluation: Lake = { ...field('eval'), name: 'EVAL - Lago Panguipulli' };

it('excludes evaluation rows before calculating pages and totals', async () => {
  const read = jest
    .fn()
    .mockResolvedValueOnce({
      items: [evaluation, field('a')],
      page: 1,
      page_size: 2,
      total: 4,
    })
    .mockResolvedValueOnce({
      items: [
        field('b'),
        { ...field('marked'), description: '[AQUA-EVAL-V1] Datos sintéticos' },
      ],
      page: 2,
      page_size: 2,
      total: 4,
    });
  const result = await listFieldLakes(read, {
    page: 2,
    page_size: 1,
    search: '  Lago ',
    region: ' Los Ríos ',
  });
  expect(result).toEqual({
    items: [field('b')],
    page: 2,
    page_size: 1,
    total: 2,
  });
  expect(read).toHaveBeenNthCalledWith(
    1,
    { page: 1, page_size: 100, search: 'Lago', region: 'Los Ríos' },
    undefined,
  );
  expect(read).toHaveBeenNthCalledWith(
    2,
    { page: 2, page_size: 100, search: 'Lago', region: 'Los Ríos' },
    undefined,
  );
});

it('does not invent records when only evaluation data are available', async () => {
  const read = jest.fn(async () => ({
    items: [evaluation],
    page: 1,
    page_size: 100,
    total: 1,
  }));
  expect(await listFieldLakes(read)).toMatchObject({ items: [], total: 0 });
});

it('rejects incomplete, changing, duplicated and oversized catalogs', async () => {
  for (const pages of [
    [{ items: [], page: 1, page_size: 100, total: 1 }],
    [
      { items: [field('a')], page: 1, page_size: 1, total: 2 },
      { items: [field('b')], page: 2, page_size: 1, total: 3 },
    ],
    [
      { items: [field('a')], page: 1, page_size: 1, total: 2 },
      { items: [field('a')], page: 2, page_size: 1, total: 2 },
    ],
    [{ items: [], page: 1, page_size: 100, total: 1001 }],
  ]) {
    const read = jest.fn();
    pages.forEach((page) => read.mockResolvedValueOnce(page));
    await expect(listFieldLakes(read)).rejects.toThrow();
  }
});

it('propagates cancellation and transport failures without substituting examples', async () => {
  const controller = new AbortController();
  controller.abort();
  const read = jest.fn();
  await expect(
    listFieldLakes(read, {}, controller.signal),
  ).rejects.toMatchObject({ name: 'AbortError' });
  expect(read).not.toHaveBeenCalled();
  const failure = new Error('network');
  read.mockRejectedValue(failure);
  await expect(listFieldLakes(read)).rejects.toBe(failure);
});
