import { newGame, tap } from './rules.ts';
import type { GameState, Jar, Town } from './types.ts';

export type Pick = (town: Town, state: GameState, random: () => number) => number;

/** How often the careful player taps without thinking. */
const MISTAKE_RATE = 0.1;

/** A small repeatable random source (mulberry32). */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function fullColumns(state: GameState): number[] {
  return state.columns.flatMap((jars, i) => (jars.length > 0 ? [i] : []));
}

export const randomPick: Pick = (_town, state, random) => {
  const options = fullColumns(state);
  return options[Math.floor(random() * options.length)];
};

/** Every possible tap, best first: not losing, fewest waiting, most landings, leftmost. */
function rankedTaps(town: Town, state: GameState): { column: number; next: GameState }[] {
  return fullColumns(state)
    .map((column) => {
      const { state: next, events } = tap(town, state, column);
      return { column, next, lands: events.filter((e) => e.type === 'land').length };
    })
    .sort(
      (a, b) =>
        Number(a.next.status === 'lost') - Number(b.next.status === 'lost') ||
        a.next.waiting.length - b.next.waiting.length ||
        b.lands - a.lands ||
        a.column - b.column,
    );
}

export const carefulPick: Pick = (town, state, random) =>
  random() < MISTAKE_RATE ? randomPick(town, state, random) : rankedTaps(town, state)[0].column;

export function winRate(town: Town, columns: Jar[][], pick: Pick, games: number, seed: number): number {
  const random = rng(seed);
  let wins = 0;
  for (let i = 0; i < games; i++) {
    let state = newGame(town, columns);
    while (state.status === 'playing' && fullColumns(state).length > 0) {
      state = tap(town, state, pick(town, state, random)).state;
    }
    if (state.status === 'won') wins++;
  }
  return wins / games;
}

/** Finds columns to tap that win without ever having more than `maxWaiting` groups waiting. */
export function solve(town: Town, columns: Jar[][], maxWaiting: number, nodeLimit = 200_000): number[] | null {
  const seen = new Set<string>();
  let nodes = 0;

  const search = (state: GameState): number[] | null => {
    if (state.status === 'won') return [];
    const key = [
      state.columns.map((c) => c.length).join(),
      state.lit.map(Number).join(''),
      state.waiting.map((g) => `${g.color}x${g.count}`).join(),
    ].join('|');
    if (seen.has(key) || ++nodes > nodeLimit) return null;
    seen.add(key);
    for (const { column, next } of rankedTaps(town, state)) {
      if (next.status === 'lost' || next.waiting.length > maxWaiting) continue;
      const rest = search(next);
      if (rest) return [column, ...rest];
    }
    return null;
  };

  return search(newGame(town, columns));
}
