import { scientificDate } from '../scientificPresentation';

it('does not invent a time for a date-only field measurement', () => {
  expect(scientificDate('2020-02-20')).toBe('20-02-2020 · hora no registrada');
});
