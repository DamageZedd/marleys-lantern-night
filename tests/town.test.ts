import { expect, test } from 'vitest';
import { firstTown, hiddenByHouse, HOUSES, TRAY, VIEW_PITCH } from '../src/game/town.ts';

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

test('no two spots hide behind each other from the camera', () => {
  const seen = town.spots.map((s) => ({ id: s.id, u: s.x, v: s.y * Math.cos(VIEW_PITCH) - s.z * Math.sin(VIEW_PITCH) }));
  for (const a of seen) {
    for (const b of seen) {
      if (a.id < b.id) {
        const gap = Math.hypot(a.u - b.u, a.v - b.v);
        expect(gap, `spots ${a.id} and ${b.id}`).toBeGreaterThanOrEqual(0.16);
      }
    }
  }
});

test('nine houses stand on the tray, each with at least 6 windows', () => {
  expect(HOUSES.length).toBe(9);
  for (const h of HOUSES) {
    expect(town.spots.filter((s) => s.house === h.id && s.kind === 'window').length).toBeGreaterThanOrEqual(6);
  }
});

test('no spot is hidden behind a house', () => {
  const hidden = town.spots.filter((s) => hiddenByHouse(s.x, s.y, s.z, s.house)).map((s) => s.id);
  expect(hidden).toEqual([]);
});

test('every spot is on the tray', () => {
  for (const s of town.spots) expect(Math.abs(s.x) + Math.abs(s.z)).toBeLessThanOrEqual(TRAY);
});

test('every window faces the camera', () => {
  for (const s of town.spots) if (s.kind === 'window') expect(Math.cos(s.yaw)).toBeGreaterThan(0.3);
});
