import { Quaternion, Vector3 } from 'three';
import { expect, test } from 'vitest';
import { Spring } from '../src/view/spring.ts';

const Y = new Vector3(0, 1, 0);
const turned = (a: number): Quaternion => new Quaternion().setFromAxisAngle(Y, a);
const angle = (q: Quaternion): number => 2 * Math.atan2(q.y, q.w);

test('a spring starts where it is told to and ends up at its goal', () => {
  const spring = new Spring(3, 0.8);
  spring.follow(turned(0), 16);
  for (let i = 0; i < 120; i++) spring.follow(turned(1), 16);
  expect(angle(spring.at)).toBeCloseTo(1, 3);
});

test('a loose spring swings past its goal, and a firm one does not', () => {
  const most = (damping: number): number => {
    const spring = new Spring(3, damping);
    spring.follow(turned(0), 16);
    let m = 0;
    for (let i = 0; i < 120; i++) m = Math.max(m, angle(spring.follow(turned(1), 16)));
    return m;
  };
  expect(most(0.35)).toBeGreaterThan(1.15);
  expect(most(1)).toBeLessThan(1.01);
});

test('a slow phone sees the same motion and nothing explodes', () => {
  const run = (dt: number): number => {
    const spring = new Spring(6, 0.35);
    spring.follow(turned(0), dt);
    for (let t = 0; t < 200; t += dt) spring.follow(turned(1), dt);
    return angle(spring.at);
  };
  expect(run(50)).toBeCloseTo(run(10), 1);
  const wild = new Spring(9, 0.2);
  for (let i = 0; i < 500; i++) wild.follow(turned(i % 2 ? 3 : -3), 50);
  expect(Math.abs(wild.at.length() - 1)).toBeLessThan(1e-3);
});
