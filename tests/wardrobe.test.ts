import { expect, test } from 'vitest';
import { existsSync } from 'node:fs';
import { ITEMS } from '../src/game/catalog.ts';
import { BOX_PRICE, coinsFor, NOTHING, openBox, SLOTS, wear } from '../src/game/wardrobe.ts';
import type { Closet } from '../src/game/wardrobe.ts';

const rich = (coins = 100_000): Closet => ({ coins, owned: [], worn: NOTHING });

test('there are 100 hats, collars, outfits and pairs of shoes, each with a model and a picture', () => {
  for (const slot of SLOTS) expect(ITEMS.filter((i) => i.slot === slot).length).toBe(100);
  expect(new Set(ITEMS.map((i) => i.name)).size).toBe(ITEMS.length);
  for (const { shape } of ITEMS) expect(existsSync(`public/models/wear/${shape}.glb`), shape).toBe(true);
  for (const { paint } of ITEMS) for (const color of paint) expect(color).toMatch(/^#[0-9a-f]{6}$/);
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

test('boxes never repeat, and hold everything in the end', () => {
  let closet = rich();
  for (let i = 0; i < ITEMS.length; i++) closet = openBox(closet)!.closet;
  expect(new Set(closet.owned).size).toBe(ITEMS.length);
  expect(openBox(closet)).toBeNull();
  expect(closet.coins).toBe(100_000 - ITEMS.length * BOX_PRICE);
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

test('boxes are fully random: everything still missing has the same chance', () => {
  const found = ITEMS.map((_, i) => openBox(rich(), () => (i + 0.5) / ITEMS.length)!.item.id);
  expect(new Set(found).size).toBe(ITEMS.length);
});
