import { expect, test } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { BOXED, ITEMS } from '../src/game/catalog.ts';
import { BOX_PRICE, coinsFor, NOTHING, openBox, SLOTS, wear } from '../src/game/wardrobe.ts';
import type { Closet } from '../src/game/wardrobe.ts';

const rich = (coins = 100_000): Closet => ({ coins, owned: [], worn: NOTHING, looks: [] });

test('there are 100 hats, collars, outfits and pairs of shoes, each with a model and a picture', () => {
  for (const slot of SLOTS) expect(BOXED.filter((i) => i.slot === slot).length).toBe(100);
  expect(new Set(ITEMS.map((i) => i.name)).size).toBe(ITEMS.length);
  for (const { id } of ITEMS) expect(existsSync(`public/models/wear/${id}.bin`), id).toBe(true);
  for (const { accents } of ITEMS) for (const color of accents) expect(color).toMatch(/^#[0-9a-f]{6}$/);
  expect(new Set(ITEMS.map((i) => i.id)).size).toBe(ITEMS.length);
  for (const { id } of ITEMS) expect(existsSync(`public/art/wear/${id}.webp`), id).toBe(true);
});

test('a first win pays more for more paws, and a replay pays only for new paws', () => {
  expect([coinsFor(1, 0), coinsFor(2, 0), coinsFor(3, 0)]).toEqual([10, 15, 20]);
  expect(coinsFor(3, 1)).toBe(10);
  expect(coinsFor(3, 2)).toBe(5);
  expect(coinsFor(3, 3)).toBe(0);
  expect(coinsFor(1, 3)).toBe(0);
});

test('careful play earns a box every two levels, any play at least every three', () => {
  expect(coinsFor(3, 0) * 2).toBeGreaterThanOrEqual(BOX_PRICE);
  expect(coinsFor(1, 0) * 3).toBeGreaterThanOrEqual(BOX_PRICE);
});

test('a box costs coins and cannot be opened without enough', () => {
  expect(openBox({ ...rich(BOX_PRICE - 1) })).toBeNull();
  const opened = openBox(rich(BOX_PRICE + 7))!;
  expect(opened.closet.coins).toBe(7);
  expect(opened.closet.owned).toEqual([opened.item.id]);
});

test('a double is sold for half the price of a box', () => {
  const closet = { ...rich(BOX_PRICE), owned: ITEMS.slice(1).map((i) => i.id) };
  const opened = openBox(closet, () => 0.99)!;
  expect(opened.double).toBe(true);
  expect(opened.closet.coins).toBe(BOX_PRICE / 2);
  expect(opened.closet.owned).toEqual(closet.owned);
});

test('there is nothing left to open once everything is found', () => {
  expect(openBox({ ...rich(), owned: ITEMS.map((i) => i.id) })).toBeNull();
});

test('every rarity turns up as often as promised', () => {
  let seed = 5;
  const random = (): number => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const seen = { common: 0, rare: 0, golden: 0 };
  for (let i = 0; i < 20_000; i++) seen[openBox(rich(), random)!.item.rarity]++;
  expect(seen.common / 20_000).toBeCloseTo(0.62, 1);
  expect(seen.rare / 20_000).toBeCloseTo(0.28, 1);
  expect(seen.golden / 20_000).toBeCloseTo(0.1, 1);
});

test('any roll of the dice gives an item', () => {
  for (const roll of [0, 0.5, 0.999999, 1]) expect(openBox(rich(), () => roll)).not.toBeNull();
});

test('one of each kind in any combination', () => {
  let closet: Closet = { ...rich(), owned: ITEMS.map((i) => i.id) };
  for (const hat of ITEMS.filter((i) => i.slot === 'hat' && i.rarity === 'golden'))
    for (const outfit of ITEMS.filter((i) => i.slot === 'outfit' && i.rarity === 'golden'))
      for (const shoes of ITEMS.filter((i) => i.slot === 'shoes' && i.rarity === 'golden')) {
        closet = wear(wear(wear({ ...closet, worn: NOTHING }, hat.id), outfit.id), shoes.id);
        expect(closet.worn).toEqual({ ...NOTHING, hat: hat.id, outfit: outfit.id, shoes: shoes.id });
      }
});

test('a new hat replaces the old one, and tapping it again takes it off', () => {
  let closet: Closet = { ...rich(), owned: ['hat_party', 'hat_crown', 'shoe_rain'] };
  closet = wear(wear(wear(closet, 'shoe_rain'), 'hat_party'), 'hat_crown');
  expect(closet.worn).toEqual({ ...NOTHING, hat: 'hat_crown', shoes: 'shoe_rain' });
  expect(wear(closet, 'hat_crown').worn.hat).toBeNull();
});

test('things that are not owned cannot be worn', () => {
  expect(wear(rich(), 'hat_crown').worn).toEqual(NOTHING);
});

test('within a rarity every item has the same chance, in no fixed order', () => {
  for (const [start, share, kind] of [[0, 0.62, 'common'], [0.62, 0.28, 'rare'], [0.9, 0.1, 'golden']] as const) {
    const all = BOXED.filter((i) => i.rarity === kind);
    const found = all.map((_, i) => {
      const rolls = [start + share / 2, (i + 0.5) / all.length];
      return openBox(rich(), () => rolls.shift()!)!.item.id;
    });
    expect(new Set(found).size).toBe(all.length);
  }
});

/** The points of a packed model, without its colors. */
function shapeOf(id: string): string {
  const file = readFileSync(`public/models/wear/${id}.bin`);
  const [points, , groups, bones] = new Uint32Array(file.buffer.slice(file.byteOffset, file.byteOffset + 16));
  const from = 40 + groups * 12 + bones * 12;
  return file.subarray(16, 40).toString('hex') + file.subarray(from, from + points * 6).toString('base64');
}

test('no two items share a model: nothing is only a new color', () => {
  expect(new Set(ITEMS.map((i) => shapeOf(i.id))).size).toBe(ITEMS.length);
});

test('the present never comes out of a gift box, and is not needed to find everything', () => {
  expect(ITEMS.filter((i) => i.gift).map((i) => i.id)).toEqual(['col_kaitlyn']);
  for (let r = 0; r < 1; r += 0.001) expect(openBox(rich(), () => r)!.item.gift).toBe(false);
  expect(openBox({ ...rich(), owned: BOXED.map((i) => i.id) })).toBeNull();
  expect(openBox({ ...rich(), owned: ITEMS.filter((i) => i.id !== 'hat_party').map((i) => i.id) })).not.toBeNull();
});
