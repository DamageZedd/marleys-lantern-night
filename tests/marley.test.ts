import { expect, test } from 'vitest';
import { nextMood } from '../src/view/marley.ts';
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
  expect(nextMood('pet', 500, 'idle', null)).toBe('pet');
  expect(nextMood('pet', 1200, 'idle', null)).toBe('idle');
  expect(nextMood('wow', 1499, 'idle', null)).toBe('wow');
  expect(nextMood('wow', 1500, 'idle', null)).toBe('idle');
});
