import type { Paws } from '../settings.ts';
import { recolor } from './levels.ts';
import type { Level } from './levels.ts';

/** What the player did with the newest village they tried. */
export interface Tonight {
  night: number;
  /** Games started until the first win. */
  tries: number;
  /** The try that won first. 0 when it was not won yet. */
  wonOn: number;
  /** The best result. */
  paws: Paws;
  /** How many nights were ever won. */
  lit: number;
}

export const NO_NIGHT: Tonight = { night: 0, tries: 0, wonOn: 0, paws: 0, lit: 0 };
/** Coins for the first win of a night. */
export const NIGHT_REWARD = 20;
/** The button appears once the player knows the game. */
export const NIGHT_FROM_LEVEL = 4;

/** A new village comes at this hour, so nobody loses one by playing past midnight. */
const MORNING = 4;
const DAY_MS = 86_400_000;
/** The levels the villages are made from: big enough to be interesting, small enough for one evening. */
const FROM = 12;
const SPAN = 30;
const FIRST_NIGHT = 20_800;

/** The number of the evening at this moment, by the player's own clock. */
export function nightOf(now: Date): number {
  const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (now.getHours() < MORNING ? 1 : 0));
  return Date.UTC(day.getFullYear(), day.getMonth(), day.getDate()) / DAY_MS;
}

export const dateOf = (night: number): string => new Date(night * DAY_MS).toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' });

const made = new Map<number, Level>();

/** The village of one night. It is the same on every phone. Each is a prepared level in other colors, with its piles in another order. */
export function tonight(night: number): Level {
  const known = made.get(night);
  if (known) return known;
  const n = Math.abs(night - FIRST_NIGHT);
  const round = Math.floor(n / SPAN);
  // Stepping by 11 mixes small and large villages through the week.
  const base = FROM + ((n * 11) % SPAN);
  const built: Level = { ...recolor(base, 1 + (round % 5), (round + n) % 3, 1 + n * 5), night };
  made.set(night, built);
  return built;
}

const during = (t: Tonight, night: number): Tonight => (t.night === night ? t : { ...NO_NIGHT, night, lit: t.lit });

/** Counts a game, up to the first win. */
export function triedTonight(t: Tonight, night: number): Tonight {
  const now = during(t, night);
  return now.wonOn > 0 ? now : { ...now, tries: now.tries + 1 };
}

export function wonTonight(t: Tonight, night: number, paws: Paws): { tonight: Tonight; coins: number } {
  const now = during(t, night);
  const best = Math.max(now.paws, paws) as Paws;
  if (now.wonOn > 0) return { tonight: { ...now, paws: best }, coins: 0 };
  const tries = Math.max(1, now.tries);
  return { tonight: { ...now, tries, wonOn: tries, paws: best, lit: now.lit + 1 }, coins: NIGHT_REWARD };
}

/** The result as a message for a friend. */
export function resultText(t: Tonight): string {
  return `Marley's Lantern Night, ${dateOf(t.night)}\n${'🐾'.repeat(t.paws)} on ${t.wonOn === 1 ? 'the first try' : `try ${t.wonOn}`}\nCan you beat that?`;
}

/** Reads a saved night and drops it when it is damaged. */
export function readTonight(saved: unknown): Tonight {
  if (!saved || typeof saved !== 'object') return NO_NIGHT;
  const t = saved as Record<keyof Tonight, unknown>;
  const whole = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0;
  if (!whole(t.night) || !whole(t.tries) || !whole(t.wonOn) || !whole(t.lit) || !whole(t.paws) || t.paws > 3) return NO_NIGHT;
  return { night: t.night, tries: t.tries, wonOn: t.wonOn, paws: t.paws as Paws, lit: t.lit };
}
