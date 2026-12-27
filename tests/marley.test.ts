import { expect, test } from 'vitest';
import { blink, nextMood } from '../src/view/marley.ts';
import type { Mood } from '../src/view/marley.ts';

test('resting follows the tail when nothing else is happening', () => {
  expect(nextMood('idle', 5, 'worried', null)).toBe('worried');
  expect(nextMood('worried', 5, 'idle', null)).toBe('idle');
});

test('yawning and celebrating hold until something else is asked for', () => {
  for (const mood of ['yawn', 'happy'] as Mood[]) {
    expect(nextMood(mood, 60_000, 'idle', null)).toBe(mood);
    expect(nextMood(mood, 10, 'idle', 'idle')).toBe('idle');
  }
});

test('petting and amazement end by themselves', () => {
  expect(nextMood('pet', 2500, 'idle', null)).toBe('pet');
  expect(nextMood('pet', 2600, 'idle', null)).toBe('idle');
  expect(nextMood('wow', 1499, 'idle', null)).toBe('wow');
  expect(nextMood('wow', 1500, 'idle', null)).toBe('idle');
});

test('a blink shuts the eyes completely, and quicker than it opens them', () => {
  const at = Array.from({ length: 101 }, (_, i) => blink(i / 100));
  expect(at[0]).toBe(0);
  expect(at[100]).toBe(0);
  expect(Math.max(...at)).toBe(1);
  expect(at.indexOf(1)).toBeLessThan(100 - at.lastIndexOf(1));
  at.slice(1).forEach((v, i) => expect(Math.abs(v - at[i])).toBeLessThan(0.08));
});
