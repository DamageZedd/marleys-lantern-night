import { expect, test } from 'vitest';
import { newGame, paws } from '../src/game/rules.ts';
import { level } from '../src/game/levels.ts';
import { carefulPick, patternWins, randomPick, solve, winRate, randomWinRate } from '../src/game/players.ts';
import { rng } from '../src/game/random.ts';
import { B, line, play, R, sevenBlue } from './helpers.ts';

test('the random source repeats for the same seed', () => {
  const a = rng(7);
  const b = rng(7);
  const first = [a(), a(), a()];
  expect([b(), b(), b()]).toEqual(first);
  for (const n of first) {
    expect(n).toBeGreaterThanOrEqual(0);
    expect(n).toBeLessThan(1);
  }
});

test('players only pick columns that still have jars', () => {
  const town = line([R]);
  const s = newGame(town, [[], [{ color: R, count: 1 }], []]);
  const random = rng(1);
  for (let i = 0; i < 20; i++) {
    expect(randomPick(town, s, random)).toBe(1);
    expect(carefulPick(town, s, random)).toBe(1);
  }
});

test('the careful player opens the way first when not making a mistake', () => {
  const { town, columns } = sevenBlue();
  expect(carefulPick(town, newGame(town, columns), () => 0.99)).toBe(1);
});

test('the solver finds a winning order that keeps within the limit', () => {
  const { town, columns } = sevenBlue();
  const moves = solve(town, columns, 3);
  expect(moves).not.toBeNull();
  const end = play(town, newGame(town, columns), moves!);
  expect(end.status).toBe('won');
  expect(paws(end)).toBe(3);
});

test('the solver reports when a town cannot be won', () => {
  const { town } = sevenBlue();
  const buried = [[...Array.from({ length: 7 }, () => ({ color: B, count: 1 })), { color: R, count: 1 }], [], []];
  expect(solve(town, buried, 4)).toBeNull();
});

test('win rate runs from never to always', () => {
  const { town, columns } = sevenBlue();
  const buried = [[...Array.from({ length: 7 }, () => ({ color: B, count: 1 })), { color: R, count: 1 }], [], []];
  expect(winRate(town, buried, randomPick, 20, 1)).toBe(0);
  expect(winRate(line([R]), [[{ color: R, count: 1 }], [], []], randomPick, 20, 1)).toBe(1);
  expect(winRate(town, columns, carefulPick, 200, 1)).toBeGreaterThan(winRate(town, columns, randomPick, 200, 1) - 0.01);
});

test('it notices when emptying one jar pile after another wins', () => {
  const town = line([R, B, R]);
  const jar = (color: typeof R | typeof B) => ({ color, count: 1 });
  expect(patternWins(town, [[jar(R)], [jar(B)], [jar(R)]])).toContain('012 all');
  const { town: hard } = sevenBlue();
  const buried = [[...Array.from({ length: 7 }, () => jar(B)), jar(R)], [], []];
  expect(patternWins(hard, buried)).toEqual([]);
});

test('the fast random player wins exactly as often as the plain one', () => {
  for (const n of [2, 4, 9, 16, 28]) {
    const { town, columns } = level(n);
    expect(randomWinRate(town, columns, 200, n)).toBe(winRate(town, columns, randomPick, 200, n));
  }
});
