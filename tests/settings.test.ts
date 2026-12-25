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

test('starts with defaults when storage is missing, blocked, or damaged', () => {
  expect(loadSettings(null)).toEqual(DEFAULTS);
  expect(loadSettings(broken)).toEqual(DEFAULTS);
  expect(loadSettings({ getItem: () => '"{broken' })).toEqual(DEFAULTS);
  expect(loadSettings({ getItem: () => 'null' })).toEqual(DEFAULTS);
  expect(loadSettings({ getItem: () => '{"best":{"easy":9,"medium":"x"},"muted":"yes"}' })).toEqual(DEFAULTS);
});

test('saving to blocked storage does not crash', () => {
  expect(() => saveSettings(broken, DEFAULTS)).not.toThrow();
  expect(() => saveSettings(null, DEFAULTS)).not.toThrow();
});

test('saved settings load back unchanged', () => {
  let text = '';
  const store = { getItem: () => text, setItem: (_k: string, v: string) => void (text = v) };
  const mine = { ...DEFAULTS, muted: true, strongSymbols: true, best: { easy: 3, medium: 1, hard: 0 } } as const;
  saveSettings(store, mine);
  expect(loadSettings(store)).toEqual(mine);
});

test('a win records the best paws and never lowers them', () => {
  const first = withResult(DEFAULTS, 'easy', 2);
  expect(first.best).toEqual({ easy: 2, medium: 0, hard: 0 });
  expect(withResult(first, 'easy', 1)).toBe(first);
  expect(withResult(first, 'easy', 3).best.easy).toBe(3);
  expect(DEFAULTS.best.easy).toBe(0);
});
