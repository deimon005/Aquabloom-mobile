import { scientificSource } from '../source';

it('does not enable synthetic results through a deep link in the normal app', () => {
  expect(scientificSource('1', true, false)).toBe('proposal');
  expect(scientificSource('1', false, false)).toBe('disabled');
  expect(scientificSource(undefined, true, false)).toBe('proposal');
});
it('allows clearly identified demonstrations only in an explicitly enabled build', () => {
  expect(scientificSource('1', true, true)).toBe('demo');
  expect(scientificSource(undefined, true, true)).toBe('proposal');
});
