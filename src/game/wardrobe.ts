import { BY_ID, ITEMS } from './catalog.ts';
import type { Item, Rarity, Slot } from './catalog.ts';
import type { Paws } from '../settings.ts';

export const SLOTS: Slot[] = ['hat', 'collar', 'outfit', 'shoes'];
export type Worn = Record<Slot, string | null>;
export const NOTHING: Worn = { hat: null, collar: null, outfit: null, shoes: null };

export interface Closet {
  coins: number;
  owned: string[];
  worn: Worn;
}

export const BOX_PRICE = 30;
/** How often each kind turns up while there are still some left to find. */
const CHANCE: Record<Rarity, number> = { common: 62, rare: 30, golden: 8 };

/** What a win pays: 10 coins, and 5 more for each extra paw. A replay only pays for paws that are new. */
export function coinsFor(paws: Paws, before: Paws): number {
  if (paws === 0) return 0;
  return before === 0 ? 5 + paws * 5 : Math.max(0, paws - before) * 5;
}

/** Buys one gift box. It always holds something new. Returns null without enough coins, or when nothing is left to find. */
export function openBox(closet: Closet, random: () => number = Math.random): { closet: Closet; item: Item } | null {
  if (closet.coins < BOX_PRICE) return null;
  const owned = new Set(closet.owned);
  const left = ITEMS.filter((item) => !owned.has(item.id));
  if (left.length === 0) return null;
  const kinds = (Object.keys(CHANCE) as Rarity[]).filter((kind) => left.some((item) => item.rarity === kind));
  let roll = random() * kinds.reduce((sum, kind) => sum + CHANCE[kind], 0);
  const kind = kinds.find((k) => (roll -= CHANCE[k]) < 0) ?? kinds[kinds.length - 1];
  const pool = left.filter((item) => item.rarity === kind);
  const item = pool[Math.min(pool.length - 1, Math.floor(random() * pool.length))];
  return { item, closet: { ...closet, coins: closet.coins - BOX_PRICE, owned: [...closet.owned, item.id] } };
}

/** Puts something on, or takes it off if Marley already wears it. */
export function wear(closet: Closet, id: string): Closet {
  const item = BY_ID.get(id);
  if (!item || !closet.owned.includes(id)) return closet;
  return { ...closet, worn: { ...closet.worn, [item.slot]: closet.worn[item.slot] === id ? null : id } };
}

export function takeOff(closet: Closet, slot: Slot): Closet {
  return { ...closet, worn: { ...closet.worn, [slot]: null } };
}

/** Reads a saved closet and drops anything that is damaged. `level` pays players who were here before there were coins. */
export function readCloset(saved: unknown, level: number): Closet {
  if (!saved || typeof saved !== 'object') return { coins: saved === undefined ? Math.min(200, (level - 1) * 10) : 0, owned: [], worn: NOTHING };
  const { coins, owned, worn } = saved as Record<string, unknown>;
  const mine = Array.isArray(owned) ? [...new Set(owned.filter((id): id is string => typeof id === 'string' && BY_ID.has(id)))] : [];
  const on = { ...NOTHING };
  if (worn && typeof worn === 'object') {
    for (const slot of SLOTS) {
      const id = (worn as Record<string, unknown>)[slot];
      if (typeof id === 'string' && mine.includes(id) && BY_ID.get(id)!.slot === slot) on[slot] = id;
    }
  }
  return { coins: typeof coins === 'number' && Number.isInteger(coins) && coins > 0 ? coins : 0, owned: mine, worn: on };
}
