import { expect, test } from 'vitest';
import { Hint, HINT_AFTER } from '../src/view/hint.ts';

const wait = (hint: Hint, ms: number, thinking = true): number => {
  for (let i = 0; i < ms; i += 50) hint.update(50, thinking);
  return hint.shown;
};

test('jars give nothing away for the first five seconds', () => {
  expect(HINT_AFTER).toBe(5000);
  const hint = new Hint();
  expect(wait(hint, 5000)).toBe(0);
  expect(wait(hint, 1000)).toBe(1);
});

test('every pour starts the five seconds again', () => {
  const hint = new Hint();
  wait(hint, 6000);
  hint.restart();
  expect(hint.shown).toBe(0);
  expect(wait(hint, 5000)).toBe(0);
});

test('time in a menu or while fireflies fly does not count', () => {
  const hint = new Hint();
  wait(hint, 4000);
  expect(wait(hint, 20000, false)).toBe(0);
  expect(wait(hint, 1000)).toBe(0);
  expect(wait(hint, 1000)).toBe(1);
});
