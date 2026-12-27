import { expect, test } from 'vitest';
import { DEFAULTS, eraseAll, loadSettings, newJourney, saveSettings, withResult } from '../src/settings.ts';
import type { Settings } from '../src/settings.ts';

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
  const mine = { ...DEFAULTS, muted: true, music: 0.2, level: 57, paws: { 1: 3, 56: 2 } as Record<number, 1 | 2 | 3>, seen: ['wait'] };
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

test('the music volume loads back, also from saves that only knew on and off', () => {
  const load = (music: unknown) => loadSettings({ getItem: () => JSON.stringify({ level: 9, music }) }).music;
  expect(load(0.8)).toBe(0.8);
  expect(load(0)).toBe(0);
  expect(load(false)).toBe(0);
  for (const other of [true, undefined, 'loud', -1, 7]) expect(load(other)).toBe(DEFAULTS.music);
});

test('coins and clothes load back, and damaged ones are dropped', () => {
  const load = (closet: unknown) => loadSettings({ getItem: () => JSON.stringify({ level: 1, closet }) }).closet;
  const mine = { coins: 35, owned: ['hat_party', 'shoe_rain'], worn: { hat: 'hat_party', collar: null, outfit: null, shoes: null } };
  expect(load(mine)).toEqual({ ...mine, looks: [] });
  expect(load({ coins: -5, owned: ['hat_party', 'nope', 'hat_party', 3], worn: { hat: 'hat_crown', shoes: 'hat_party', outfit: 9 } })).toEqual({ coins: 0, owned: ['hat_party'], worn: { hat: null, collar: null, outfit: null, shoes: null }, looks: [] });
  expect(load('junk')).toEqual({ coins: 0, owned: [], worn: { hat: null, collar: null, outfit: null, shoes: null }, looks: [] });
});

test('players who were here before coins get some for the levels they won', () => {
  expect(loadSettings({ getItem: () => '{"level":4}' }).closet.coins).toBe(30);
  expect(loadSettings({ getItem: () => '{"level":500}' }).closet.coins).toBe(200);
  expect(loadSettings(null).closet.coins).toBe(0);
});

test('a new game starts at level 1 but keeps coins, clothes and settings', () => {
  const old = { ...DEFAULTS, level: 30, music: 0.2, paws: { 3: 2 } as Record<number, 2>, closet: { ...DEFAULTS.closet, coins: 55, owned: ['hat_party'] } };
  const fresh = newJourney(old);
  expect(fresh.level).toBe(1);
  expect(fresh.paws).toEqual({});
  expect(fresh.closet).toEqual(old.closet);
  expect(fresh.music).toBe(0.2);
});

test('deleting everything leaves nothing but the sound and display choices', () => {
  const played: Settings = { ...DEFAULTS, muted: true, music: 0.2, strongSymbols: true, level: 30, paws: { 1: 3 }, seen: ['color', 'present'], closet: { coins: 400, owned: ['hat_party', 'col_kaitlyn'], worn: { hat: 'hat_party', collar: 'col_kaitlyn', outfit: null, shoes: null }, looks: ['sweets'] } };
  expect(eraseAll(played)).toEqual({ ...DEFAULTS, muted: true, music: 0.2, strongSymbols: true });
});
