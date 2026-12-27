import { describe, expect, test } from 'vitest';
import { level, onScreen, preview, shape, targets } from '../src/game/levels.ts';
import { carefulPick, patternWins, randomPick, solve, winRate } from '../src/game/players.ts';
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
  expect(shape(3).colors).toBe(4);
  expect(shape(4).colors).toBe(5);
  expect(shape(6).colors).toBe(6);
});

test('every level adds a house and the map keeps growing', () => {
  for (let n = 1; n <= 55; n++) expect(level(n).village.houses.length, `level ${n}`).toBe(n + 2);
  expect(shape(1).cells).toBe(4);
  expect(shape(12).cells).toBeGreaterThanOrEqual(7);
  expect(shape(50).cells).toBeGreaterThanOrEqual(12);
});

test('lanterns cover the whole map, not only the middle', () => {
  for (const n of [5, 15, 30, 55]) {
    const { town, village } = level(n);
    for (const side of [(s: { x: number; z: number }) => s.x, (s: { x: number; z: number }) => -s.x, (s: { x: number; z: number }) => s.z, (s: { x: number; z: number }) => -s.z]) {
      expect(Math.max(...town.spots.map(side)), `level ${n}`).toBeGreaterThan(village.half * 0.6);
    }
  }
});

test('levels are meant to get harder without end', () => {
  for (let n = 5; n <= 200; n++) {
    expect(targets(n).random[1]).toBeLessThanOrEqual(targets(n - 1).random[1]);
    expect(targets(n).careful[0]).toBeLessThanOrEqual(targets(n - 1).careful[0]);
  }
});

test.each([
  [3, 0.75],
  [5, 0.5],
  [8, 0.35],
  [12, 0.22],
  [20, 0.12],
  [40, 0.08],
  [100, 0.08],
])('random tapping rarely wins level %i', (n, most) => {
  const { town, columns } = level(n);
  expect(winRate(town, columns, randomPick, 400, 11)).toBeLessThanOrEqual(most);
});

test('no level after the first two can be beaten by tapping in a fixed pattern', () => {
  const easy: string[] = [];
  for (let n = 3; n <= 340; n++) {
    const { town, columns } = level(n);
    const wins = patternWins(town, columns);
    if (wins.length > 0) easy.push(`level ${n}: ${wins.join(', ')}`);
  }
  expect(easy).toEqual([]);
}, 60_000);

test('guessing stops working early and never works again', () => {
  const band = (from: number): number =>
    [0, 1, 2, 3].reduce((sum, i) => sum + winRate(level(from + i).town, level(from + i).columns, randomPick, 200, 5), 0) / 4;
  const [first, ...later] = [1, 8, 14, 24, 60, 120, 290].map(band);
  expect(first).toBeGreaterThan(0.45);
  for (const rate of later) expect(rate, later.map((r) => r.toFixed(2)).join(' ')).toBeLessThanOrEqual(0.15);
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

test('links between lanterns are easy to read: they never cross and never pass over another lantern', () => {
  for (const n of [1, 4, 8, 13, 24, 45, 120]) {
    const { town, village } = level(n);
    const at = town.spots.map(onScreen);
    const start = onScreen(village.start);
    const links = town.spots.flatMap((s) => s.neighbors.filter((m) => m > s.id).map((m) => [at[s.id], at[m]] as const));
    links.push(...town.lampNeighbors.map((m) => [start, at[m]] as const));
    const side = (a: number[], b: number[], c: number[]): number => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
    links.forEach(([a, b], i) => {
      for (const [c, d] of links.slice(i + 1)) {
        if ([a, b].includes(c) || [a, b].includes(d)) continue;
        expect(side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0, `level ${n}`).toBe(false);
      }
      for (const p of at) {
        if (p === a || p === b) continue;
        const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / ((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2)));
        expect(Math.hypot(a[0] + t * (b[0] - a[0]) - p[0], a[1] + t * (b[1] - a[1]) - p[1]), `level ${n}`).toBeGreaterThan(0.3);
      }
    });
    for (let i = 0; i < at.length; i++) for (let j = 0; j < i; j++) expect(Math.hypot(at[i][0] - at[j][0], at[i][1] - at[j][1]), `level ${n}`).toBeGreaterThanOrEqual(0.8);
  }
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
  test('can earn three paws, and careful play often wins', () => {
    expect(solve(town, columns, 2, 40_000)).not.toBeNull();
    expect(winRate(town, columns, carefulPick, 200, 3)).toBeGreaterThanOrEqual(0.4);
  });
});

test('levels past the prepared list differ from the ones they come from', () => {
  const [a, b, c] = [level(101), level(301), level(501)];
  expect(a.town.spots.map((s) => s.color)).not.toEqual(b.town.spots.map((s) => s.color));
  expect(b.columns).not.toEqual(c.columns);
  expect([b.number, b.town.spots.length]).toEqual([301, a.town.spots.length]);
});

test('a level is ready at once, however far the player gets', () => {
  // Phones are several times slower than the computer that runs this.
  for (const n of [30, 299, 300, 301, 5000]) {
    const start = performance.now();
    level(n);
    expect(performance.now() - start, `level ${n}`).toBeLessThan(400);
  }
});

test.each([301, 502, 5000])('level %i, past the prepared list, is still fair', (n) => {
  const { town, columns } = level(n);
  expect(solve(town, columns, 2, 40_000)).not.toBeNull();
  expect(winRate(town, columns, carefulPick, 200, 3)).toBeGreaterThanOrEqual(0.4);
});
