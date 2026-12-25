import { describe, expect, test } from 'vitest';
import { LEVELS, level, preview, TARGETS } from '../src/game/levels.ts';
import { carefulPick, randomPick, solve, winRate } from '../src/game/players.ts';
import { newGame, tap } from '../src/game/rules.ts';
import { LANTERNS, TRAY } from '../src/game/village.ts';

test('the village has 70 to 90 lanterns, on the tray and far enough apart to tell apart', () => {
  expect(LANTERNS.length).toBeGreaterThanOrEqual(70);
  expect(LANTERNS.length).toBeLessThanOrEqual(90);
  for (const a of LANTERNS) {
    expect(Math.max(Math.abs(a.x), Math.abs(a.z))).toBeLessThanOrEqual(TRAY);
    for (const b of LANTERNS) if (a !== b) expect(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)).toBeGreaterThanOrEqual(0.7);
  }
});

test('there are 20 levels that grow from one color to five', () => {
  expect(LEVELS.length).toBe(20);
  const colors = LEVELS.map((_, i) => new Set(level(i).town.spots.map((s) => s.color)).size);
  expect(colors[0]).toBe(1);
  expect(colors[1]).toBe(2);
  expect(colors[19]).toBe(5);
  for (let i = 1; i < 20; i++) expect(colors[i]).toBeGreaterThanOrEqual(colors[i - 1]);
  expect(level(0).town.spots.length).toBeLessThanOrEqual(10);
});

test('the first level cannot be lost and every tap lights something', () => {
  const { town, columns } = level(0);
  let state = newGame(town, columns);
  while (state.status === 'playing') {
    const column = state.columns.findIndex((c) => c.length > 0);
    const next = tap(town, state, column);
    expect(next.events.some((e) => e.type === 'land')).toBe(true);
    state = next.state;
  }
  expect(state.status).toBe('won');
});

test('the third level teaches waiting and chains: its best play frees a waiting group', () => {
  const { town, columns } = level(2);
  let state = newGame(town, columns);
  let chained = false;
  for (const column of LEVELS[2].lesson!) {
    const next = tap(town, state, column);
    chained ||= next.events.some((e) => e.type === 'land' && e.chain > 0);
    state = next.state;
  }
  expect(chained).toBe(true);
});

test('a preview shows exactly the lanterns a tap would light', () => {
  const { town, columns } = level(6);
  const state = newGame(town, columns);
  for (const column of [0, 1, 2]) {
    const lands = tap(town, state, column).events.flatMap((e) => (e.type === 'land' ? [e.spot] : []));
    expect(preview(town, state, column)).toEqual(lands);
  }
  expect(preview(town, state, 0)).not.toBe(state.lit);
});

describe.each(LEVELS.map((_, i) => i))('level index %i', (i) => {
  const { town, columns } = level(i);
  test('fireflies match lanterns, and every lantern can be reached', () => {
    for (const d of town.distance) expect(Number.isFinite(d)).toBe(true);
    for (const color of new Set(town.spots.map((s) => s.color))) {
      const flies = columns.flat().filter((j) => j.color === color).reduce((n, j) => n + j.count, 0);
      expect(flies).toBe(town.spots.filter((s) => s.color === color).length);
    }
  });
  test('it is fair: three paws are possible and the win rates fit its place', () => {
    const target = TARGETS(i);
    expect(solve(town, columns, 3)).not.toBeNull();
    const random = winRate(town, columns, randomPick, 300, 1);
    expect(random).toBeGreaterThanOrEqual(target.random[0]);
    expect(random).toBeLessThanOrEqual(target.random[1]);
    expect(winRate(town, columns, carefulPick, 300, 1)).toBeGreaterThanOrEqual(target.careful);
  });
});
