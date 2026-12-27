import { NOTHING, readCloset } from './game/wardrobe.ts';
import type { Closet } from './game/wardrobe.ts';
import { NO_NIGHT, readTonight } from './game/tonight.ts';
import type { Tonight } from './game/tonight.ts';

export type Paws = 0 | 1 | 2 | 3;

export interface Settings {
  muted: boolean;
  /** The volume of the music, from 0 (off) to 1. */
  music: number;
  reducedMotion: boolean;
  strongSymbols: boolean;
  /** The highest level that is open. */
  level: number;
  /** The best result of every finished level. */
  paws: Record<number, Paws>;
  /** Coins, and everything Marley owns and wears. */
  closet: Closet;
  /** The village of the evening. */
  tonight: Tonight;
  /** Lessons that were already shown. */
  seen: string[];
}

export const KEY = 'marleys-lantern-night-2';

export const DEFAULTS: Settings = { muted: false, music: 0.5, reducedMotion: false, strongSymbols: false, level: 1, paws: {}, closet: { coins: 0, owned: [], worn: NOTHING, looks: [] }, tonight: NO_NIGHT, seen: [] };

export function loadSettings(store: Pick<Storage, 'getItem'> | null): Settings {
  try {
    return readSettings(JSON.parse(store?.getItem(KEY) ?? 'null'));
  } catch {
    // Storage is blocked or damaged. Start fresh.
    return readSettings(null);
  }
}

/** Reads saved settings and drops anything that is damaged. */
export function readSettings(parsed: unknown): Settings {
  const saved: Partial<Record<keyof Settings, unknown>> = parsed && typeof parsed === 'object' ? parsed : {};
  const paws: Record<number, Paws> = {};
  if (saved.paws && typeof saved.paws === 'object') {
    for (const [level, value] of Object.entries(saved.paws)) {
      if (Number.isInteger(Number(level)) && (value === 1 || value === 2 || value === 3)) paws[Number(level)] = value;
    }
  }
  const level = typeof saved.level === 'number' && Number.isInteger(saved.level) && saved.level > 0 ? saved.level : 1;
  return {
    muted: saved.muted === true,
    music: readVolume(saved.music),
    reducedMotion: saved.reducedMotion === true,
    strongSymbols: saved.strongSymbols === true,
    level,
    paws,
    closet: readCloset(saved.closet, level),
    tonight: readTonight(saved.tonight),
    seen: Array.isArray(saved.seen) ? saved.seen.filter((s): s is string => typeof s === 'string') : [],
  };
}

/** Older saves only knew music on or off. */
function readVolume(saved: unknown): number {
  if (saved === false) return 0;
  return typeof saved === 'number' && saved >= 0 && saved <= 1 ? saved : DEFAULTS.music;
}

/** Records a win: opens the next level and keeps the best paws. */
export function withResult(settings: Settings, level: number, paws: Paws): Settings {
  const best = Math.max(paws, settings.paws[level] ?? 0) as Paws;
  return { ...settings, level: Math.max(settings.level, level + 1), paws: { ...settings.paws, [level]: best } };
}

/** Starts the levels over. Coins and clothes stay: Marley keeps his things. */
export function newJourney(settings: Settings): Settings {
  return { ...settings, level: 1, paws: {} };
}

/** Deletes levels, paws, coins, clothes and lessons. Only sound and display choices stay. */
export function eraseAll({ muted, music, reducedMotion, strongSymbols }: Settings): Settings {
  return { ...DEFAULTS, muted, music, reducedMotion, strongSymbols };
}

export function saveSettings(store: Pick<Storage, 'setItem'> | null, settings: Settings): void {
  try {
    store?.setItem(KEY, JSON.stringify(settings));
  } catch {
    // Storage is blocked or full. The game still works, it just forgets.
  }
}
