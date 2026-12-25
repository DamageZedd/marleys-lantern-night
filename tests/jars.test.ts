import { describe, expect, test } from 'vitest';
import { makeJars, ORDERS, TARGETS } from '../src/game/jars.ts';
import type { Difficulty } from '../src/game/jars.ts';
import { carefulPick, randomPick, solve, winRate } from '../src/game/players.ts';
import { firstTown } from '../src/game/town.ts';

const town = firstTown();
const seeds = Array.from({ length: 50 }, (_, i) => i + 1);

test('jars hold exactly as many fireflies as there are spots of each color', () => {
  for (const seed of seeds) {
    const jars = makeJars(town, seed, 8, 14).flat();
    for (const color of [0, 1, 2, 3, 4]) {
      const fireflies = jars.filter((j) => j.color === color).reduce((sum, j) => sum + j.count, 0);
      expect(fireflies).toBe(town.spots.filter((s) => s.color === color).length);
    }
  }
});

test('jar sizes stay between 1 and the maximum', () => {
  for (const seed of seeds) {
    for (const jar of makeJars(town, seed, 8, 14).flat()) {
      expect(jar.count).toBeGreaterThanOrEqual(1);
      expect(jar.count).toBeLessThanOrEqual(14);
    }
  }
});

test('the same seed gives the same jars', () => {
  expect(makeJars(town, 5, 8, 14)).toEqual(makeJars(town, 5, 8, 14));
  expect(makeJars(town, 5, 8, 14)).not.toEqual(makeJars(town, 6, 8, 14));
});

test('three columns differ in length by at most one', () => {
  for (const seed of seeds) {
    const lengths = makeJars(town, seed, 8, 14).map((c) => c.length);
    expect(lengths.length).toBe(3);
    expect(Math.max(...lengths) - Math.min(...lengths)).toBeLessThanOrEqual(1);
  }
});

describe.each(['easy', 'medium', 'hard'] as Difficulty[])('%s', (difficulty) => {
  const { seed, min, max } = ORDERS[difficulty];
  const columns = makeJars(town, seed, min, max);
  const target = TARGETS[difficulty];

  test('random tapping wins as often as intended', () => {
    const rate = winRate(town, columns, randomPick, 500, 1);
    expect(rate).toBeGreaterThanOrEqual(target.random[0]);
    expect(rate).toBeLessThanOrEqual(target.random[1]);
  });

  test('careful play wins as often as intended', () => {
    expect(winRate(town, columns, carefulPick, 500, 1)).toBeGreaterThanOrEqual(target.careful);
  }, 30_000);

  test('three paws are possible', () => {
    expect(solve(town, columns, 3)).not.toBeNull();
  }, 30_000);
});
