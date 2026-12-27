import { expect, test } from 'vitest';
import { newGame, openSpots, paws, reachable, tap } from '../src/game/rules.ts';
import { B, line, play, R, sevenBlue } from './helpers.ts';

test('chains release waiting groups and win', () => {
  const town = line([R, B, R, B]);
  const s = newGame(town, [[{ color: B, count: 2 }], [{ color: R, count: 2 }], []]);
  const first = tap(town, s, 0);
  expect(first.state.waiting).toEqual([{ color: B, count: 2, slot: 0 }]);
  const second = tap(town, first.state, 1);
  const lands = second.events.filter((e) => e.type === 'land');
  expect(lands.map((e) => e.spot)).toEqual([0, 1, 2, 3]);
  expect(lands.map((e) => e.chain)).toEqual([0, 1, 1, 2]);
  expect(second.state.status).toBe('won');
  expect(second.events.at(-1)).toEqual({ type: 'win' });
  expect(paws(second.state)).toBe(3);
});

test('fourth group uses the tail, fifth loses', () => {
  const { town, columns } = sevenBlue();
  const four = play(town, newGame(town, columns), [0, 0, 0, 0]);
  expect(four.waiting.map((g) => g.slot)).toEqual([0, 1, 2, 3]);
  expect(four.usedTail).toBe(true);
  expect(four.status).toBe('playing');
  const fifth = tap(town, four, 0);
  expect(fifth.state.status).toBe('lost');
  expect(fifth.events.at(-1)).toEqual({ type: 'lose' });
  expect(paws(fifth.state)).toBe(0);
});

test('can recover from a full tail', () => {
  const { town, columns } = sevenBlue();
  const end = play(town, newGame(town, columns), [0, 0, 0, 0, 1, 0, 0, 0]);
  expect(end.status).toBe('won');
  expect(paws(end)).toBe(1);
});

test('three waiting groups without the tail earn two paws, and two earn three', () => {
  const { town, columns } = sevenBlue();
  expect(paws(play(town, newGame(town, columns), [0, 0, 0, 1, 0, 0, 0, 0]))).toBe(2);
  expect(paws(play(town, newGame(town, columns), [0, 0, 1, 0, 0, 0, 0, 0]))).toBe(3);
});

test('empty columns and finished towns ignore taps', () => {
  const { town, columns } = sevenBlue();
  const s = newGame(town, columns);
  expect(tap(town, s, 2)).toEqual({ state: s, events: [] });
  const lost = play(town, s, [0, 0, 0, 0, 0, 0, 0]);
  expect(tap(town, lost, 1)).toEqual({ state: lost, events: [] });
});

test('a tap does not change the state it was given', () => {
  const { town, columns } = sevenBlue();
  const s = newGame(town, columns);
  const before = structuredClone(s);
  tap(town, s, 1);
  expect(s).toEqual(before);
});

test('open spots are sorted by distance from the lamp', () => {
  const town = line([R, R, B]);
  expect(town.distance).toEqual([1, 2, 3]);
  expect(openSpots(town, [false, false, false], R)).toEqual([0]);
  expect(openSpots(town, [true, true, false], B)).toEqual([2]);
});

test('light spreads outward from the middle, one step at a time', () => {
  const town = line([R, B, R, B]);
  expect(reachable(town, [false, false, false, false])).toEqual([0]);
  expect(reachable(town, [true, false, false, false])).toEqual([1]);
  expect(reachable(town, [true, true, true, true])).toEqual([]);
});
