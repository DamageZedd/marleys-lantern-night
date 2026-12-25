import { expect, test } from 'vitest';
import { KNOCK_MS, nextMood } from '../src/view/marley.ts';
import type { Mood } from '../src/view/marley.ts';

test('a knock takes 350 ms and then returns to idle', () => {
  expect(KNOCK_MS).toBe(350);
  expect(nextMood('knock', 349, 'idle', null)).toBe('knock');
  expect(nextMood('knock', 350, 'idle', null)).toBe('idle');
});

test('a finished knock returns to worried while the tail is full', () => {
  expect(nextMood('knock', 350, 'worried', null)).toBe('worried');
});

test('a knock interrupts everything, including another knock', () => {
  const moods: Mood[] = ['idle', 'worried', 'pet', 'wow', 'knock', 'yawn', 'happy'];
  for (const mood of moods) expect(nextMood(mood, 10, 'idle', 'knock')).toBe('knock');
});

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
