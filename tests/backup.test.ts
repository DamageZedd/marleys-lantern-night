import { expect, test } from 'vitest';
import { fromCode, toCode } from '../src/backup.ts';
import { ITEMS } from '../src/game/catalog.ts';
import { DEFAULTS } from '../src/settings.ts';
import type { Settings } from '../src/settings.ts';

const mine: Settings = {
  ...DEFAULTS, music: 0.2, level: 42, paws: { 1: 3, 41: 2 }, seen: ['color', 'present'],
  closet: { coins: 77, owned: ['hat_donut', 'col_kaitlyn'], worn: { hat: 'hat_donut', collar: null, outfit: null, shoes: null }, looks: ['sweets'] },
};

test('a backup brings back everything on another phone, but not its volume', () => {
  const back = fromCode(toCode(mine), { ...DEFAULTS, music: 0.9 })!;
  expect(back).toEqual({ ...mine, music: 0.9 });
});

test('line breaks and spaces from a chat do no harm', () => {
  const code = toCode(mine);
  expect(fromCode(`  ${code.slice(0, 30)}\n${code.slice(30)} \n`, DEFAULTS)?.level).toBe(42);
});

test('a damaged, cut or strange code is refused', () => {
  const code = toCode(mine);
  for (const bad of ['', 'hello', code.slice(0, -4), code.replace('.', '.A'), code.slice(5)]) expect(fromCode(bad, DEFAULTS)).toBeNull();
});

test('a full wardrobe still fits in one message', () => {
  const full = { ...mine, closet: { ...mine.closet, owned: ITEMS.map((i) => i.id) } };
  expect(toCode(full).length).toBeLessThan(10_000);
  expect(fromCode(toCode(full), DEFAULTS)?.closet.owned.length).toBe(ITEMS.length);
});
