import { expect, test } from 'vitest';
import { DEFAULTS, loadSettings, saveSettings, withResult } from '../src/settings.ts';

const broken = {
  getItem: () => {
    throw new Error('blocked');
  },
  setItem: () => {
    throw new Error('blocked');
  },
};

test('starts at level 1 when storage is missing, blocked, or damaged', () => {
  for (const store of [null, broken, { getItem: () => '"{broken' }, { getItem: () => 'null' }, { getItem: () => '{"level":-4,"paws":{"1":9,"x":2},"muted":"yes","seen":7}' }]) {
    expect(loadSettings(store)).toEqual(DEFAULTS);
  }
  expect(DEFAULTS.level).toBe(1);
});

test('saving to blocked storage does not crash', () => {
  expect(() => saveSettings(broken, DEFAULTS)).not.toThrow();
  expect(() => saveSettings(null, DEFAULTS)).not.toThrow();
});

test('saved progress loads back unchanged', () => {
  let text = '';
  const store = { getItem: () => text, setItem: (_k: string, v: string) => void (text = v) };
  const mine = { ...DEFAULTS, muted: true, music: false, level: 57, paws: { 1: 3, 56: 2 } as Record<number, 1 | 2 | 3>, seen: ['wait'] };
  saveSettings(store, mine);
  expect(loadSettings(store)).toEqual(mine);
});

test('a win opens the next level, keeps the best paws, and never goes backward', () => {
  const first = withResult(DEFAULTS, 1, 2);
  expect(first.level).toBe(2);
  expect(first.paws).toEqual({ 1: 2 });
  expect(withResult(first, 1, 1)).toEqual(first);
  expect(withResult(first, 1, 3).paws).toEqual({ 1: 3 });
  const far = { ...first, level: 40 };
  expect(withResult(far, 5, 3).level).toBe(40);
  expect(DEFAULTS.paws).toEqual({});
});

test('music starts on for saves made before there was music', () => {
  expect(loadSettings({ getItem: () => '{"level":9}' }).music).toBe(true);
});
