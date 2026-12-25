import { PerspectiveCamera } from 'three';
import { expect, test } from 'vitest';
import { at, fitCamera, placeCamera, STAGE } from '../src/view/stage.ts';
import { JAR_WIDTH, JAR_X, JAR_Y } from '../src/view/jarsView.ts';

const SCREENS = [
  [320, 568],
  [360, 800],
  [390, 844],
  [412, 915],
  [768, 1024],
  [844, 390],
];

const seen = (x: number, y: number, z: number, width: number, height: number) => {
  const camera = new PerspectiveCamera();
  placeCamera(camera, fitCamera(width, height), width / height);
  const p = at(x, y, z).project(camera);
  return { x: ((p.x + 1) / 2) * width, y: ((1 - p.y) / 2) * height };
};

test.each(SCREENS)('the whole scene fits a %i by %i screen', (width, height) => {
  for (const [x, y] of [[50, 60], [STAGE.width - 50, 60], [50, STAGE.height - 60], [STAGE.width - 50, STAGE.height - 60]]) {
    const p = seen(x, y, 0, width, height);
    expect(p.x).toBeGreaterThanOrEqual(0);
    expect(p.x).toBeLessThanOrEqual(width);
    expect(p.y).toBeGreaterThanOrEqual(0);
    expect(p.y).toBeLessThanOrEqual(height);
  }
});

test.each([[360, 720], [360, 800], [412, 915]])('nothing hides behind a 48 pixel navigation bar on a %i by %i phone', (width, height) => {
  const camera = new PerspectiveCamera();
  placeCamera(camera, fitCamera(width, height, 48), width / height);
  const row = (y: number) => ((1 - at(724, y, 0).project(camera).y) / 2) * height;
  expect(row(STAGE.height - 60)).toBeLessThanOrEqual(height - 48);
  expect(row(60)).toBeGreaterThanOrEqual(0);
});

test('depth does not move anything out of place when seen from the front', () => {
  const near = seen(300, 700, 8, 390, 844);
  const far = seen(300, 700, -14, 390, 844);
  expect(near.x).toBeCloseTo(far.x, 3);
  expect(near.y).toBeCloseTo(far.y, 3);
});

test('jars are at least 64 pixels wide on a 390 pixel phone and do not overlap', () => {
  for (const x of JAR_X) {
    const left = seen(x - JAR_WIDTH / 2, JAR_Y, 0, 390, 844).x;
    const right = seen(x + JAR_WIDTH / 2, JAR_Y, 0, 390, 844).x;
    expect(right - left).toBeGreaterThanOrEqual(64);
    expect(left).toBeGreaterThanOrEqual(0);
    expect(right).toBeLessThanOrEqual(390);
  }
  expect(JAR_X[1] - JAR_X[0]).toBeGreaterThan(JAR_WIDTH);
  expect(JAR_X[2] - JAR_X[1]).toBeGreaterThan(JAR_WIDTH);
});
