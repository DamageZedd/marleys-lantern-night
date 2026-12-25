import { expect, test } from 'vitest';
import { CONSTELLATION, firstTown, HOUSES } from '../src/game/town.ts';

const town = firstTown();

test('has 280 to 320 spots whose ids match their index', () => {
  expect(town.spots.length).toBeGreaterThanOrEqual(280);
  expect(town.spots.length).toBeLessThanOrEqual(320);
  town.spots.forEach((s, i) => expect(s.id).toBe(i));
});

test('uses exactly five colors, each on at least 30 spots', () => {
  const counts = new Map<number, number>();
  for (const s of town.spots) counts.set(s.color, (counts.get(s.color) ?? 0) + 1);
  expect(counts.size).toBe(5);
  for (const n of counts.values()) expect(n).toBeGreaterThanOrEqual(30);
});

test('neighbor links go both ways and never to the same spot', () => {
  for (const s of town.spots) {
    for (const n of s.neighbors) {
      expect(n).not.toBe(s.id);
      expect(town.spots[n].neighbors).toContain(s.id);
    }
  }
});

test('every spot can be reached from the lamp', () => {
  for (const d of town.distance) expect(Number.isFinite(d)).toBe(true);
});

test('has at least 24 stars, and the constellation only joins stars', () => {
  expect(town.spots.filter((s) => s.kind === 'star').length).toBeGreaterThanOrEqual(24);
  expect(CONSTELLATION.length).toBeGreaterThan(20);
  for (const pair of CONSTELLATION) for (const id of pair) expect(town.spots[id].kind).toBe('star');
});

test('no two spots hide behind each other', () => {
  for (const a of town.spots) {
    for (const b of town.spots) {
      if (a.id < b.id) {
        const gap = Math.hypot(a.x - b.x, a.y - b.y);
        expect(gap, `spots ${a.id} and ${b.id}`).toBeGreaterThanOrEqual(0.16);
      }
    }
  }
});

test('every house has windows', () => {
  for (const h of HOUSES) {
    expect(town.spots.filter((s) => s.house === h.id && s.kind === 'window').length).toBeGreaterThan(10);
  }
});
