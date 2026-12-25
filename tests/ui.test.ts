import { expect, test } from 'vitest';
import { afterPause, menuLevels } from '../src/ui.ts';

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

test('the menu offers every open level, newest first', () => {
  expect(menuLevels(1)).toEqual([1]);
  expect(menuLevels(4)).toEqual([4, 3, 2, 1]);
  expect(menuLevels(1000).length).toBe(200);
});
