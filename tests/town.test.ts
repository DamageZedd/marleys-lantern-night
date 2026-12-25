import { expect, test } from 'vitest';
import { firstTown, PICTURE } from '../src/game/town.ts';

const town = firstTown();

test('has 160 to 220 lights whose ids match their index', () => {
  expect(town.spots.length).toBeGreaterThanOrEqual(160);
  expect(town.spots.length).toBeLessThanOrEqual(220);
  town.spots.forEach((s, i) => expect(s.id).toBe(i));
});

test('uses exactly five colors, each on at least 20 lights', () => {
  const counts = new Map<number, number>();
  for (const s of town.spots) counts.set(s.color, (counts.get(s.color) ?? 0) + 1);
  expect(counts.size).toBe(5);
  for (const n of counts.values()) expect(n).toBeGreaterThanOrEqual(20);
});

test('neighbor links go both ways and never to the same light', () => {
  for (const s of town.spots) {
    for (const n of s.neighbors) {
      expect(n).not.toBe(s.id);
      expect(town.spots[n].neighbors).toContain(s.id);
    }
  }
});

test('every light can be reached from the lamp', () => {
  for (const d of town.distance) expect(Number.isFinite(d)).toBe(true);
});

test('no two lights overlap', () => {
  for (const a of town.spots) {
    for (const b of town.spots) {
      if (a.id < b.id) expect(Math.hypot(a.x - b.x, a.y - b.y), `${a.id} and ${b.id}`).toBeGreaterThanOrEqual(26);
    }
  }
});

test('every light is on the picture', () => {
  for (const s of town.spots) {
    expect(s.x).toBeGreaterThan(0);
    expect(s.x).toBeLessThan(PICTURE.width);
    expect(s.y).toBeGreaterThan(0);
    expect(s.y).toBeLessThan(PICTURE.height);
  }
});
