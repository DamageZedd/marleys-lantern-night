import { expect, test } from 'vitest';
import { BY_ID } from '../src/game/catalog.ts';
import { finishLook, foundSlots, LOOK_REWARD, lookOf, LOOKS, reaction, wearLook } from '../src/game/looks.ts';
import { NOTHING, SLOTS } from '../src/game/wardrobe.ts';
import type { Closet } from '../src/game/wardrobe.ts';

const closet = (owned: string[]): Closet => ({ coins: 0, owned, worn: NOTHING, looks: [] });
const sweets = ['hat_donut', 'col_cookie', 'out_cupcake', 'shoe_icecream'];

test('every look is made of real clothes in the right slots', () => {
  expect(new Set(LOOKS.map((l) => l.id)).size).toBe(LOOKS.length);
  for (const l of LOOKS) for (const slot of SLOTS) {
    expect(l.parts[slot].length).toBeGreaterThan(0);
    for (const id of l.parts[slot]) expect(BY_ID.get(id)?.slot, `${l.id} ${id}`).toBe(slot);
  }
});

test('any matching mix completes a look, and it pays once', () => {
  const dressed = wearLook(closet(sweets), LOOKS.find((l) => l.id === 'sweets')!)!;
  expect(lookOf(dressed.worn)?.id).toBe('sweets');
  const paid = finishLook(dressed)!;
  expect(paid.closet.coins).toBe(LOOK_REWARD);
  expect(finishLook(paid.closet)).toBeNull();
});

test('a look with a missing slot cannot be worn and pays nothing', () => {
  const short = closet(sweets.slice(1));
  const look = LOOKS.find((l) => l.id === 'sweets')!;
  expect(foundSlots(short, look)).toEqual(['collar', 'outfit', 'shoes']);
  expect(wearLook(short, look)).toBeNull();
  expect(finishLook({ ...short, worn: { hat: null, collar: sweets[1], outfit: sweets[2], shoes: sweets[3] } })).toBeNull();
});

test('Marley has something to say about everything', () => {
  for (const id of BY_ID.keys()) expect(reaction(id).line.length).toBeGreaterThan(3);
  expect(reaction('hat_nightcap').feeling).toBe('yawn');
});
