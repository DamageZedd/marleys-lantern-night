import { describe, expect, test } from 'vitest';
import { level, preview, shape, targets } from '../src/game/levels.ts';
import { carefulPick, randomPick, solve, winRate } from '../src/game/players.ts';
import { newGame, paws, tap } from '../src/game/rules.ts';
import { makeVillage } from '../src/game/village.ts';

const plan = (n: number): string => {
  const { village } = level(n);
  return JSON.stringify([village.stream, village.houses.map((h) => [h.kind, h.x, h.z, h.turn]), village.trees.map((t) => [t.x, t.z])]);
};

test('no two levels share a town layout', () => {
  const seen = new Set<string>();
  for (let n = 1; n <= 40; n++) seen.add(plan(n));
  expect(seen.size).toBe(40);
}, 60_000);

test('a level is the same every time it is built', () => {
  expect(makeVillage(1234, 5, 6)).toEqual(makeVillage(1234, 5, 6));
  expect(level(9)).toBe(level(9));
});

test('levels grow: more colors, more lanterns, bigger towns', () => {
  for (let n = 2; n <= 60; n++) {
    const a = shape(n - 1);
    const b = shape(n);
    expect(b.colors).toBeGreaterThanOrEqual(a.colors);
    expect(b.lights).toBeGreaterThanOrEqual(a.lights);
    expect(b.cells).toBeGreaterThanOrEqual(a.cells);
  }
  expect(shape(1).colors).toBe(1);
  expect(shape(15).colors).toBe(5);
});

test('levels are meant to get harder without end', () => {
  for (let n = 5; n <= 200; n++) {
    expect(targets(n).random[1]).toBeLessThanOrEqual(targets(n - 1).random[1]);
    expect(targets(n).careful).toBeLessThanOrEqual(targets(n - 1).careful);
  }
});

test('measured difficulty really rises as levels go by', () => {
  const band = (from: number): number =>
    [0, 1, 2, 3].reduce((sum, i) => sum + winRate(level(from + i).town, level(from + i).columns, randomPick, 200, 5), 0) / 4;
  const rates = [1, 8, 14, 24, 60].map(band);
  for (let i = 1; i < rates.length; i++) expect(rates[i], `bands ${rates.map((r) => r.toFixed(2)).join(' ')}`).toBeLessThan(rates[i - 1]);
}, 60_000);

test('the first level cannot be lost, and every tap lights something', () => {
  const { town, columns } = level(1);
  let state = newGame(town, columns);
  while (state.status === 'playing') {
    const next = tap(town, state, state.columns.findIndex((c) => c.length > 0));
    expect(next.events.some((e) => e.type === 'land')).toBe(true);
    state = next.state;
  }
  expect(paws(state)).toBe(3);
});

test('a preview shows exactly the lanterns a tap would light, and changes nothing', () => {
  const { town, columns } = level(9);
  const state = newGame(town, columns);
  const before = structuredClone(state);
  for (const column of [0, 1, 2]) {
    expect(preview(town, state, column)).toEqual(tap(town, state, column).events.flatMap((e) => (e.type === 'land' ? [e.spot] : [])));
  }
  expect(state).toEqual(before);
});

describe.each([1, 2, 3, 4, 5, 7, 9, 12, 15, 18, 22, 27, 35, 50, 90, 200])('level %i', (n) => {
  const { town, columns, village } = level(n);
  test('is complete and spread out enough to tap and see', () => {
    for (const d of town.distance) expect(Number.isFinite(d)).toBe(true);
    for (const color of new Set(town.spots.map((s) => s.color))) {
      const flies = columns.flat().filter((j) => j.color === color).reduce((sum, j) => sum + j.count, 0);
      expect(flies).toBe(town.spots.filter((s) => s.color === color).length);
    }
    for (const a of town.spots) {
      expect(Math.max(Math.abs(a.x), Math.abs(a.z))).toBeLessThanOrEqual(village.half);
      for (const b of town.spots) if (a.id < b.id) expect(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)).toBeGreaterThanOrEqual(0.7);
    }
  });
  test('can earn three paws, and careful play wins most of the time', () => {
    expect(solve(town, columns, 3, 20_000)).not.toBeNull();
    expect(winRate(town, columns, carefulPick, 200, 3)).toBeGreaterThanOrEqual(0.55);
  });
});

test('a level is ready at once, however far the player gets', () => {
  // Phones are several times slower than the computer that runs this.
  for (const n of [30, 299, 600, 601, 5000]) {
    const start = performance.now();
    level(n);
    expect(performance.now() - start, `level ${n}`).toBeLessThan(400);
  }
});

test.each([601, 777, 5000])('level %i, past the prepared list, is still fair', (n) => {
  const { town, columns } = level(n);
  expect(solve(town, columns, 3, 20_000)).not.toBeNull();
  expect(winRate(town, columns, carefulPick, 200, 3)).toBeGreaterThanOrEqual(0.55);
});
