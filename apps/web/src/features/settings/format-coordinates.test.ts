import { expect, it } from 'vitest';
import { formatCoordinates } from './format-coordinates';

it('names the hemisphere instead of using a sign', () => {
  expect(formatCoordinates({ latitude: 30.0074, longitude: 31.4913 })).toBe(
    '30.0074° N, 31.4913° E',
  );
  expect(formatCoordinates({ latitude: -33.9, longitude: -70.65 })).toBe('33.9000° S, 70.6500° W');
});
