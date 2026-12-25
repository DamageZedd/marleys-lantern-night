import type { Difficulty } from './game/jars.ts';

export type Paws = 0 | 1 | 2 | 3;

export interface Settings {
  muted: boolean;
  reducedMotion: boolean;
  strongSymbols: boolean;
  best: Record<Difficulty, Paws>;
}

const KEY = 'marleys-lantern-night';

export const DEFAULTS: Settings = {
  muted: false,
  reducedMotion: false,
  strongSymbols: false,
  best: { easy: 0, medium: 0, hard: 0 },
};

export function loadSettings(store: Pick<Storage, 'getItem'> | null): Settings {
  let saved: Partial<Settings> = {};
  try {
    const parsed: unknown = JSON.parse(store?.getItem(KEY) ?? 'null');
    if (parsed && typeof parsed === 'object') saved = parsed;
  } catch {
    // Storage is blocked or damaged. Start fresh.
  }
  const flag = (name: 'muted' | 'reducedMotion' | 'strongSymbols'): boolean =>
    typeof saved[name] === 'boolean' ? saved[name] : DEFAULTS[name];
  const best = (name: Difficulty): Paws => {
    const value = saved.best?.[name];
    return value === 1 || value === 2 || value === 3 ? value : 0;
  };
  return {
    muted: flag('muted'),
    reducedMotion: flag('reducedMotion'),
    strongSymbols: flag('strongSymbols'),
    best: { easy: best('easy'), medium: best('medium'), hard: best('hard') },
  };
}

/** Records a win. Returns the same settings when it is not a new best. */
export function withResult(settings: Settings, level: Difficulty, paws: Paws): Settings {
  if (paws <= settings.best[level]) return settings;
  return { ...settings, best: { ...settings.best, [level]: paws } };
}

export function saveSettings(store: Pick<Storage, 'setItem'> | null, settings: Settings): void {
  try {
    store?.setItem(KEY, JSON.stringify(settings));
  } catch {
    // Storage is blocked or full. The game still works, it just forgets.
  }
}
