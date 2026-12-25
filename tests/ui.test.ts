import { expect, test } from 'vitest';
import { DEFAULTS } from '../src/settings.ts';
import { afterPause, isOpen } from '../src/ui.ts';

test('a tap left over from fast play does not skip a new screen', () => {
  let now = 1000;
  let runs = 0;
  const tap = afterPause(600, () => runs++, () => now);
  now = 1599;
  tap();
  expect(runs).toBe(0);
  now = 1600;
  tap();
  expect(runs).toBe(1);
});

test('each level opens after the one before it is finished', () => {
  expect(isOpen('easy', DEFAULTS.best)).toBe(true);
  expect(isOpen('medium', DEFAULTS.best)).toBe(false);
  expect(isOpen('medium', { easy: 1, medium: 0, hard: 0 })).toBe(true);
  expect(isOpen('hard', { easy: 1, medium: 0, hard: 0 })).toBe(false);
});
