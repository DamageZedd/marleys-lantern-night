import { expect, test } from 'vitest';
import { noteFor } from '../src/audio/sound.ts';

test('the first note is middle C', () => {
  expect(noteFor(0, 0)).toBeCloseTo(261.63, 2);
});

test('big chains play an octave higher', () => {
  expect(noteFor(0, 3)).toBeCloseTo(noteFor(0, 0) * 2, 5);
});

test('every note is C, D, E, G or A, and never shrill', () => {
  for (let landing = 0; landing <= 400; landing++) {
    for (let chain = 0; chain <= 10; chain++) {
      const hz = noteFor(landing, chain);
      const semitone = ((Math.round(12 * Math.log2(hz / 261.6256)) % 12) + 12) % 12;
      expect([0, 2, 4, 7, 9]).toContain(semitone);
      expect(hz).toBeLessThanOrEqual(2100);
    }
  }
});
