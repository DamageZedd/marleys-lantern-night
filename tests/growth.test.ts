import { expect, test } from 'vitest';
import { boardSize, roomSize } from '../src/view/growth.ts';
import { shape } from '../src/game/levels.ts';

test('the board grows until it fills the screen, then the table outgrows the room', () => {
  expect(boardSize(1)).toBeLessThan(0.85);
  expect(boardSize(12)).toBeCloseTo(1);
  expect(roomSize(12)).toBe(1);
  expect(roomSize(70)).toBeLessThan(0.8);
  for (let n = 2; n <= 300; n++) {
    expect(boardSize(n)).toBeGreaterThanOrEqual(boardSize(n - 1));
    expect(boardSize(n)).toBeLessThanOrEqual(1);
    expect(roomSize(n)).toBeLessThanOrEqual(roomSize(n - 1));
    expect(roomSize(n)).toBeGreaterThanOrEqual(0.7);
  }
  // Something gets bigger with every level.
  for (let n = 2; n <= 70; n++) expect(boardSize(n) / roomSize(n), `level ${n}`).toBeGreaterThan(boardSize(n - 1) / roomSize(n - 1));
});

test('high levels have many more buildings and lanterns', () => {
  expect(shape(78).houses).toBe(80);
  expect(shape(65).lights).toBe(130);
  expect(shape(78).cells).toBeGreaterThan(shape(40).cells);
});
