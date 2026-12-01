import { captureCompleteness } from '../domain/captureCompleteness';

const photo = 'file:///observation.jpg';
const previous = 'file:///previous.jpg';

it.each([
  [null, null, false, false, 'Faltan fotografía disponible y ubicación'],
  [null, null, true, false, 'Falta una fotografía disponible'],
  [photo, photo, true, false, 'Falta una fotografía disponible'],
  [photo, null, false, false, 'Falta ubicación'],
  [photo, null, true, true, 'Esto no implica envío ni validación'],
  [photo, previous, true, true, 'Esto no implica envío ni validación'],
] as const)(
  'classifies photo %s, missing photo %s and location %s',
  (uri, unavailable, location, complete, message) => {
    const result = captureCompleteness(uri, unavailable, location);
    expect(result.complete).toBe(complete);
    expect(result.message).toContain(message);
  },
);
