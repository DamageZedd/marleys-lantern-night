import { expect, test } from 'vitest';
import { MOST, panBy, WHOLE, zoomAt } from '../src/view/zoom.ts';
import type { Zoom } from '../src/view/zoom.ts';

/** The place in the picture that is under a point of the screen. */
const under = (z: Zoom, p: number, axis: 'x' | 'y'): number => 0.5 + z[axis] + (p - 0.5) / z.scale;

test('the spot between the fingers stays between the fingers', () => {
  const z = zoomAt(zoomAt(WHOLE, 1.6, 0.4, 0.55), 1.5, 0.6, 0.5);
  const next = zoomAt(z, 1.2, 0.45, 0.52);
  expect(under(next, 0.45, 'x')).toBeCloseTo(under(z, 0.45, 'x'));
  expect(under(next, 0.52, 'y')).toBeCloseTo(under(z, 0.52, 'y'));
});

test('zoom stays between the whole scene and close up', () => {
  expect(zoomAt(WHOLE, 0.2, 0.1, 0.9)).toEqual(WHOLE);
  expect(zoomAt(WHOLE, 100, 0.5, 0.5).scale).toBe(MOST);
});

test('panning follows the finger and stops at the edge', () => {
  const z = zoomAt(WHOLE, 2, 0.5, 0.5);
  expect(panBy(z, 0.1, 0).x).toBeCloseTo(-0.05);
  expect(panBy(z, -9, 9)).toEqual({ scale: 2, x: 0.25, y: -0.25 });
  expect(panBy(WHOLE, 0.3, 0.3)).toEqual(WHOLE);
});

test('pinching back out always returns to the whole scene', () => {
  let z = panBy(zoomAt(WHOLE, 3, 0.9, 0.1), -0.4, 0.4);
  for (let i = 0; i < 20; i++) z = zoomAt(z, 0.8, 0.3, 0.7);
  expect(z).toEqual(WHOLE);
});
