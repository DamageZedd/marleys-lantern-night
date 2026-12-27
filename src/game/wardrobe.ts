import { BOXED, BY_ID } from './catalog.ts';
import type { Item, Rarity, Slot } from './catalog.ts';
import type { Paws } from '../settings.ts';

export const SLOTS: Slot[] = ['hat', 'collar', 'outfit', 'shoes'];
export type Worn = Record<Slot, string | null>;
export const NOTHING: Worn = { hat: null, collar: null, outfit: null, shoes: null };

export interface Closet {
  coins: number;
  owned: string[];
  worn: Worn;
  /** Looks that were already paid for. */
  looks: string[];
}

/** True once every gift box could only hold doubles. */
export function foundAll(closet: Closet): boolean {
  return BOXED.every((item) => closet.owned.includes(item.id));
}

export const BOX_PRICE = 30;
/** What a double sells for. */
export const DOUBLE_PRICE = BOX_PRICE / 2;
/** What a win pays: 10 coins, and 5 more for each extra paw. A replay only pays for paws that are new. */
export function coinsFor(paws: Paws, before: Paws): number {
  if (paws === 0) return 0;
  return before === 0 ? 5 + paws * 5 : Math.max(0, paws - before) * 5;
}

/** How often a box holds each kind. Within a kind, every item is equally likely. */
const CHANCE: [Rarity, number][] = [['common', 0.62], ['rare', 0.28], ['golden', 0.1]];

export interface Opened {
  closet: Closet;
  item: Item;
  /** Marley already had this one, so it was sold for half the price of a box. */
  double: boolean;
}

/** Buys one gift box. Returns null without enough coins, or when everything is found. */
export function openBox(closet: Closet, random: () => number = Math.random): Opened | null {
  if (closet.coins < BOX_PRICE || foundAll(closet)) return null;
  let roll = random();
  const [kind] = CHANCE.find(([, share]) => (roll -= share) < 0) ?? CHANCE[0];
  const pool = BOXED.filter((item) => item.rarity === kind);
  const item = pool[Math.min(pool.length - 1, Math.floor(random() * pool.length))];
  const double = closet.owned.includes(item.id);
  return { item, double, closet: { ...closet, coins: closet.coins - BOX_PRICE + (double ? DOUBLE_PRICE : 0), owned: double ? closet.owned : [...closet.owned, item.id] } };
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
  if (!saved || typeof saved !== 'object') return { coins: saved === undefined ? Math.min(200, (level - 1) * 10) : 0, owned: [], worn: NOTHING, looks: [] };
  const { coins, owned, worn, looks } = saved as Record<string, unknown>;
  const mine = Array.isArray(owned) ? [...new Set(owned.filter((id): id is string => typeof id === 'string' && BY_ID.has(id)))] : [];
  const on = { ...NOTHING };
  if (worn && typeof worn === 'object') {
    for (const slot of SLOTS) {
      const id = (worn as Record<string, unknown>)[slot];
      if (typeof id === 'string' && mine.includes(id) && BY_ID.get(id)!.slot === slot) on[slot] = id;
    }
  }
  return { coins: typeof coins === 'number' && Number.isInteger(coins) && coins > 0 ? coins : 0, owned: mine, worn: on, looks: Array.isArray(looks) ? [...new Set(looks.filter((l): l is string => typeof l === 'string'))] : [] };
}
