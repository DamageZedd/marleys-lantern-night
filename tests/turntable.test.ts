import { expect, test } from 'vitest';
import { Turntable } from '../src/view/turntable.ts';

const QUARTER = Math.PI / 2;
const settle = (t: Turntable, ms = 3000): void => {
  for (let i = 0; i < ms; i += 16) t.update(16);
};

test('a finger turns the village all the way around, in both directions', () => {
  for (const way of [1, -1]) {
    const t = new Turntable();
    for (let i = 0; i < 400; i++) t.turn(way * 0.02);
    expect(t.angle * way).toBeCloseTo(8);
  }
});

test('it comes to rest with a corner to the front, as big as before', () => {
  const t = new Turntable();
  for (let i = 0; i < 60; i++) {
    t.turn(0.015);
    t.update(16);
  }
  expect(t.size).toBeLessThan(1);
  t.release();
  settle(t);
  expect(t.angle).toBeCloseTo(QUARTER);
  expect(t.size).toBe(1);
  expect(t.turned).toBe(true);
});

test('a tiny drag changes nothing, a clear one moves on by a side', () => {
  for (const [drag, goal] of [[0.15, 0], [-0.15, 0], [0.45, QUARTER], [-0.45, -QUARTER]]) {
    const t = new Turntable();
    for (let i = 0; i < 30; i++) {
      t.turn(drag / 30);
      t.update(30);
    }
    settle(new Turntable());
    t.release();
    settle(t);
    expect(t.angle).toBeCloseTo(goal);
  }
});

test('it finds the short way back to the start', () => {
  const t = new Turntable();
  t.turn(QUARTER * 7);
  t.release();
  settle(t);
  const before = t.angle;
  t.home();
  settle(t);
  expect(Math.abs(t.angle - before)).toBeLessThanOrEqual(Math.PI + 0.01);
  expect(t.turned).toBe(false);
  t.reset();
  expect(t.angle).toBe(0);
});

test('its corners never reach Marley, who sits beside it', () => {
  const t = new Turntable();
  for (let a = 0; a < 7; a += 0.05) {
    t.reset();
    t.turn(a);
    // From the middle to the edge, straight toward Marley, for a square tray with half a diagonal of 5.35.
    const off = Math.abs(a - Math.round(a / QUARTER) * QUARTER);
    expect((5.35 * Math.SQRT1_2 * t.size) / Math.cos(off)).toBeLessThanOrEqual(4.31);
    expect(t.size).toBeGreaterThan(0.78);
  }
});
