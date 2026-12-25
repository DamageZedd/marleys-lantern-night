import { PerspectiveCamera, Vector3 } from 'three';
import { expect, test } from 'vitest';
import { JAR_X, JAR_Z } from '../src/view/jarsView.ts';
import { fitCamera, FRAME, placeCamera } from '../src/view/stage.ts';

const PHONES: [number, number][] = [[320, 568], [360, 720], [360, 800], [390, 844], [412, 915], [768, 1024]];

const seen = (p: [number, number, number], width: number, height: number, top: number, bottom: number) => {
  const camera = new PerspectiveCamera();
  placeCamera(camera, fitCamera(width, height, top, bottom), width / height);
  const v = new Vector3(...p).project(camera);
  return { x: ((v.x + 1) / 2) * width, y: ((1 - v.y) / 2) * height };
};

test.each(PHONES)('everything important fits between the level bar and the navigation bar on a %i by %i screen', (width, height) => {
  for (const p of FRAME) {
    const s = seen(p, width, height, 110, 48);
    expect(s.x).toBeGreaterThanOrEqual(0);
    expect(s.x).toBeLessThanOrEqual(width);
    expect(s.y).toBeGreaterThanOrEqual(110 - 2);
    expect(s.y).toBeLessThanOrEqual(height - 48 + 2);
  }
});

test('jars are at least 64 pixels wide to tap on a 390 pixel phone and do not overlap', () => {
  const edge = (x: number) => seen([x, 1, JAR_Z], 390, 844, 110, 48).x;
  for (const x of JAR_X) expect(edge(x + 1.5) - edge(x - 1.5)).toBeGreaterThanOrEqual(64);
  expect(JAR_X[1] - JAR_X[0]).toBeGreaterThanOrEqual(3.1);
});
