import { expect, test } from 'vitest';
import { Route } from '../src/view/route.ts';

const HOME = { x: 3.75, z: -3.75 };
const JARS = [-4.15, -1, 2.15].map((x) => ({ x, z: 7 }));
const make = () => new Route(HOME, { x: 4.7, z: 3.4 }, JARS, -0.3);

test('Marley is home and resting until asked', () => {
  const route = make();
  expect(route.at(0)).toMatchObject({ kind: 'rest', position: HOME, height: 0 });
  expect(route.resting).toBe(true);
});

test('the paw touches the jar while Marley stands beside it', () => {
  for (const column of [0, 1, 2]) {
    const route = make();
    const touch = route.knock(column, 0);
    const m = route.at(touch);
    expect(m.kind).toBe('swat');
    expect(m.position).toEqual(JARS[column]);
  }
});

test('trips are quick enough to keep up with play', () => {
  for (const column of [0, 1, 2]) expect(make().knock(column, 0)).toBeLessThanOrEqual(950);
  const route = make();
  const first = route.knock(1, 0);
  expect(route.knock(2, 0) - first).toBeLessThanOrEqual(500);
  const again = route.knock(2, 0);
  expect(again - route.knock(2, 0)).toBeGreaterThanOrEqual(-250);
});

test('Marley never jumps from one place to another without moving between them', () => {
  const route = make();
  const taps: Record<number, number> = { 100: 2, 200: 0, 900: 0, 2600: 1, 5200: 2, 5300: 1, 7000: 0 };
  let last = route.at(0);
  const kinds = new Set<string>();
  for (let now = 0; now < 16_000; now += 10) {
    if (now in taps) route.knock(taps[now], now);
    const m = route.at(now);
    kinds.add(m.kind);
    expect(Math.hypot(m.position.x - last.position.x, m.position.z - last.position.z), `at ${now}`).toBeLessThan(0.45);
    expect(Math.abs(m.height - last.height), `height at ${now}`).toBeLessThan(0.45);
    last = m;
  }
  expect([...kinds].sort()).toEqual(['leap', 'rest', 'swat', 'walk']);
});

test('jars are knocked over in the order they were tapped', () => {
  const route = make();
  const times = [2, 0, 1, 1].map((c) => route.knock(c, 0));
  expect([...times].sort((a, b) => a - b)).toEqual(times);
  [2, 0, 1, 1].forEach((c, i) => expect(route.at(times[i]).position).toEqual(JARS[c]));
});

test('Marley walks home after a while with nothing to do', () => {
  const route = make();
  route.knock(0, 0);
  let walked = false;
  for (let now = 0; now < 8000; now += 16) if (route.at(now).kind === 'walk') walked = true;
  expect(walked).toBe(true);
  expect(route.resting).toBe(true);
});
