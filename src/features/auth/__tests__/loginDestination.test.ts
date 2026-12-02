import { loginDestination } from '../application/loginDestination';

const lake = '11111111-1111-4111-8111-111111111111';
const item = '22222222-2222-4222-8222-222222222222';

it.each([
  ['/profile', '/profile'],
  [
    `/lakes/${lake}/observations`,
    { pathname: '/lakes/[id]/observations', params: { id: lake } },
  ],
  [
    `/lakes/${lake}/estimates`,
    { pathname: '/lakes/[id]/estimates', params: { id: lake } },
  ],
  [
    `/lakes/${lake}/estimates/${item}`,
    {
      pathname: '/lakes/[id]/estimates/[estimateId]',
      params: { id: lake, estimateId: item },
    },
  ],
  [
    `/scientific/jobs/${item}`,
    { pathname: '/scientific/jobs/[jobId]', params: { jobId: item } },
  ],
  [
    `/lakes/${lake}/estimates?demo=1`,
    { pathname: '/lakes/[id]/estimates', params: { id: lake, demo: '1' } },
  ],
  [
    `/lakes/${lake}/estimates/${item}?include_satellite=1`,
    {
      pathname: '/lakes/[id]/estimates/[estimateId]',
      params: { id: lake, estimateId: item, include_satellite: '1' },
    },
  ],
  [
    `/scientific/jobs/${item}?demo=1`,
    {
      pathname: '/scientific/jobs/[jobId]',
      params: { jobId: item, demo: '1' },
    },
  ],
] as const)('restores the supported destination %s', (value, expected) => {
  expect(loginDestination(value)).toEqual(expected);
});

it.each([
  { value: undefined },
  { value: ['/profile', '/catalog'] },
  { value: '/catalog' },
  { value: 'https://example.test/profile' },
  { value: '/profile?mode=preview' },
  { value: '/lakes/inexistente/observations' },
  { value: `/lakes/${lake}/estimates/inexistente` },
  { value: `/lakes/${lake}/estimates?demo=1&redirect=https://example.test` },
  { value: `/scientific/jobs/${item}/extra` },
])('falls back to home for unsupported destinations: %j', ({ value }) => {
  expect(loginDestination(value)).toBe('/');
});
