import { expect, test } from 'vitest';
import { BIG, Habits, LASTS_MS } from '../src/view/habits.ts';
import type { Habit } from '../src/view/habits.ts';

function watch(ms: number, seed = 1, free: (t: number) => boolean = () => true): { kind: Habit; at: number }[] {
  let s = seed;
  const habits = new Habits(() => (s = (s * 16807) % 2147483647) / 2147483647);
  const seen: { kind: Habit; at: number }[] = [];
  let last: Habit | null = null;
  for (let t = 0; t < ms; t += 50) {
    const now = habits.update(50, free(t))?.kind ?? null;
    if (now && now !== last) seen.push({ kind: now, at: t });
    last = now;
  }
  return seen;
}

test('left alone, he does all the things a cat does', () => {
  const kinds = new Set(watch(600_000).map((h) => h.kind));
  expect([...kinds].sort()).toEqual(Object.keys(LASTS_MS).sort());
});

test('he never does nothing for long, and never the same big thing twice in a row', () => {
  const seen = watch(600_000, 7);
  seen.slice(1).forEach((h, i) => expect(h.at - seen[i].at - LASTS_MS[seen[i].kind]).toBeLessThan(6000));
  const big = seen.filter((h) => BIG.includes(h.kind));
  expect(big.length).toBeGreaterThan(8);
  big.slice(1).forEach((h, i) => expect(h.kind).not.toBe(big[i].kind));
});

test('he drops everything the moment he is needed', () => {
  const habits = new Habits(() => 0.5);
  let now = null;
  for (let t = 0; t < 60_000 && !now; t += 50) now = habits.update(50, true);
  expect(now).not.toBeNull();
  expect(habits.update(50, false)).toBeNull();
  expect(habits.update(50, true)).toBeNull();
});

test('big habits wait until the player has been quiet for a while', () => {
  const busy = watch(300_000, 3, (t) => t % 6000 > 200);
  expect(busy.length).toBeGreaterThan(10);
  expect(busy.some((h) => BIG.includes(h.kind))).toBe(false);
});
