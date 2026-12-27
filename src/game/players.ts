import { rng } from './random.ts';
import { newGame, tap } from './rules.ts';
import { TAIL_SLOT } from './types.ts';
import type { GameState, Jar, Town } from './types.ts';

export type Pick = (town: Town, state: GameState, random: () => number) => number;

/** How often the careful player taps without thinking. */
const MISTAKE_RATE = 0.1;

function fullColumns(state: GameState): number[] {
  return state.columns.flatMap((jars, i) => (jars.length > 0 ? [i] : []));
}

export const randomPick: Pick = (_town, state, random) => {
  const options = fullColumns(state);
  return options[Math.floor(random() * options.length)];
};

/** Every possible tap, best first: not losing, fewest waiting, most landings, leftmost. */
function rankedTaps(town: Town, state: GameState): { column: number; next: GameState; lands: number }[] {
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

/** Takes the tap that looks best. Between equally good ones it has no favorite pile, just like a person. */
export const carefulPick: Pick = (town, state, random) => {
  if (random() < MISTAKE_RATE) return randomPick(town, state, random);
  const taps = rankedTaps(town, state);
  const same = taps.filter((t) => t.next.status === taps[0].next.status && t.next.waiting.length === taps[0].next.waiting.length && t.lands === taps[0].lands);
  return same[Math.floor(random() * same.length)].column;
};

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

/** Plays whole games many times faster than `tap` does. The level search plays millions of them. */
function quickGames(town: Town, columns: Jar[][]): (choose: (options: number[]) => number) => boolean {
  const { spots, distance } = town;
  const rank = spots.map((s) => s.id).sort((a, b) => distance[a] - distance[b] || a - b);
  const place = new Int32Array(spots.length);
  rank.forEach((id, i) => (place[id] = i));
  const lit = new Uint8Array(spots.length);
  const open: number[][] = [[], [], [], [], [], []];
  const offer = (id: number): void => {
    // Keeps the reachable lanterns of a color sorted, the one closest to the lamp last.
    const list = open[spots[id].color];
    let at = list.length;
    while (at > 0 && place[list[at - 1]] < place[id]) at--;
    if (list[at - 1] !== id && list[at] !== id) list.splice(at, 0, id);
  };
  return (choose) => {
    lit.fill(0);
    for (const list of open) list.length = 0;
    for (const s of spots) if (distance[s.id] === 1) offer(s.id);
    const next = [0, 0, 0];
    let dark = spots.length;
    let waiting: { color: number; count: number }[] = [];
    const land = (group: { color: number; count: number }): boolean => {
      const list = open[group.color];
      let landed = false;
      while (group.count > 0 && list.length > 0) {
        const id = list.pop()!;
        lit[id] = 1;
        dark--;
        group.count--;
        landed = true;
        for (const n of spots[id].neighbors) if (!lit[n]) offer(n);
      }
      return landed;
    };
    while (dark > 0) {
      const options = [0, 1, 2].filter((c) => next[c] < columns[c].length);
      if (options.length === 0) break;
      const column = choose(options);
      const jar = columns[column][next[column]++];
      const poured = { color: jar.color as number, count: jar.count };
      let moved = true;
      while (moved) {
        moved = land(poured);
        for (const group of waiting) moved = land(group) || moved;
        waiting = waiting.filter((g) => g.count > 0);
      }
      if (poured.count > 0) {
        if (waiting.length > TAIL_SLOT) break;
        waiting.push(poured);
      }
    }
    return dark === 0;
  };
}

/** The same as `winRate` with `randomPick`, but many times faster. */
export function randomWinRate(town: Town, columns: Jar[][], games: number, seed: number): number {
  const random = rng(seed);
  const play = quickGames(town, columns);
  let wins = 0;
  for (let game = 0; game < games; game++) if (play((options) => options[Math.floor(random() * options.length)])) wins++;
  return wins / games;
}

const ORDERS = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];

/** The ways to win without looking: one, two, three or all jars from each pile in turn, in any order. */
export function patternWins(town: Town, columns: Jar[][]): string[] {
  const play = quickGames(town, columns);
  const wins: string[] = [];
  for (const order of ORDERS) {
    for (const run of [1, 2, 3, Infinity]) {
      let at = 0;
      let done = 0;
      const won = play((options) => {
        while (done === run || !options.includes(order[at])) {
          at = (at + 1) % 3;
          done = 0;
        }
        done++;
        return order[at];
      });
      if (won) wins.push(`${order.join('')} ${run === Infinity ? 'all' : run}`);
    }
  }
  return wins;
}
