import { PerspectiveCamera, Vector3 } from 'three';
import { expect, test } from 'vitest';
import { fitCamera, placeCamera } from '../src/view/stage.ts';
import { JAR_HIT_WIDTH, JAR_X } from '../src/view/jarsView.ts';

const SCREENS = [
  [320, 568],
  [390, 844],
  [430, 932],
  [768, 1024],
  [844, 390],
];

test.each(SCREENS)('the whole play area fits a %i by %i screen', (width, height) => {
  const camera = new PerspectiveCamera();
  placeCamera(camera, fitCamera(width, height), width / height);
  for (const x of [-5, 5]) {
    for (const y of [-4, 12]) {
      const p = new Vector3(x, y, 2).project(camera);
      expect(Math.abs(p.x)).toBeLessThanOrEqual(1);
      expect(Math.abs(p.y)).toBeLessThanOrEqual(1);
    }
  }
});

test('jars are at least 64 pixels wide to tap on a 390 pixel screen, and do not overlap', () => {
  const camera = new PerspectiveCamera();
  placeCamera(camera, fitCamera(390, 844), 390 / 844);
  for (const x of JAR_X) {
    const left = new Vector3(x - JAR_HIT_WIDTH / 2, -3, 2.6).project(camera).x;
    const right = new Vector3(x + JAR_HIT_WIDTH / 2, -3, 2.6).project(camera).x;
    expect(((right - left) / 2) * 390).toBeGreaterThanOrEqual(64);
    expect(right).toBeLessThanOrEqual(1);
  }
  expect(JAR_X[1] - JAR_X[0]).toBeGreaterThanOrEqual(JAR_HIT_WIDTH);
  expect(JAR_X[2] - JAR_X[1]).toBeGreaterThanOrEqual(JAR_HIT_WIDTH);
});
