import { carefulPick, patternWins, randomWinRate, solve, winRate } from './players.ts';
import { rng, shuffle } from './random.ts';
import { makeTown, tap } from './rules.ts';
import type { Color, GameState, Jar, Spot, Town } from './types.ts';
import { makeVillage } from './village.ts';
import { VARIANTS } from './variants.ts';
import type { Season, Village } from './village.ts';

export interface Level {
  /** Starts at 1 and never ends. */
  number: number;
  /** Set when this is the village of one evening instead of a level on the journey. */
  night?: number;
  village: Village;
  town: Town;
  columns: Jar[][];
}

/** Lanterns are at least this far apart as the player sees them, more so on bigger maps. */
const APART = 0.8;
/** Phones cannot draw an endless town, so from here on only the layout changes. */
const MOST_HOUSES = 80;
const MOST_LIGHTS = 130;
/** With no more groups waiting than this, a level can still earn three paws. */
const TIDY = 2;
/** How much one winning tapping pattern counts against a level, next to the share of random games won. */
const PATTERN_COST = 0.05;
/** The scenery changes every few levels. */
const PER_SEASON = 5;
const SEASONS: Season[] = ['summer', 'autumn', 'winter', 'spring'];

/** How a level should feel, from simulated players. Random tapping soon stops working, and later even careful tapping without a plan often fails. */
export function targets(number: number): { random: [number, number]; careful: [number, number] } {
  if (number <= 2) return { random: [0.9, 1], careful: [0.95, 1] };
  const most = Math.max(0.05, 0.62 * Math.exp(-(number - 3) / 6));
  return { random: [0, most], careful: [Math.max(0.55, 0.78 - number * 0.01), Math.max(0.85, 1.1 - number * 0.02)] };
}

/** What a level is made of. */
export function shape(number: number): { colors: number; lights: number; cells: number; houses: number; jar: [number, number] } {
  const colors = number <= 2 ? number : number === 3 ? 4 : number <= 5 ? 5 : 6;
  // Every level adds a house, and the map grows to make room for it.
  const houses = Math.min(MOST_HOUSES, number + 2);
  let cells = 4;
  while (houses > (cells * cells - cells - 1) * 0.42) cells++;
  const lights = Math.min(MOST_LIGHTS, number <= 2 ? 6 + number * 3 : 27 + Math.round(number * 1.6));
  // Fewer than about 20 jars leave too little to plan, and then any way of tapping wins.
  const jar: [number, number] = number <= 2 ? [2, 3] : number <= 9 ? [1, 2] : number <= 20 ? [1, 3] : number <= 45 ? [2, 4] : [2, 5];
  return { colors, lights, cells, houses, jar };
}

/** Where a point of the village appears to the player: across, and up. The view is turned by an eighth and looks down at 45 degrees. */
export function onScreen(p: { x: number; y: number; z: number }): [number, number] {
  return [(p.x - p.z) * Math.SQRT1_2, p.y * Math.SQRT1_2 - (p.x + p.z) / 2];
}

/**
 * Links lanterns that look next to each other: two are linked when no third one is closer to both.
 * Seen on screen, such links never cross and always join the whole village. Returns the lanterns linked to the lamp.
 */
function link(spots: Spot[], start: { x: number; y: number; z: number }): number[] {
  const at = [...spots.map(onScreen), onScreen(start)];
  const gap = (i: number, j: number): number => Math.hypot(at[i][0] - at[j][0], at[i][1] - at[j][1]);
  const lamp: number[] = [];
  for (let i = 0; i < at.length; i++) {
    for (let j = i + 1; j < at.length; j++) {
      const d = gap(i, j);
      if (at.some((_, k) => k !== i && k !== j && Math.max(gap(i, k), gap(j, k)) < d)) continue;
      if (j === spots.length) lamp.push(i);
      else {
        spots[i].neighbors.push(j);
        spots[j].neighbors.push(i);
      }
    }
  }
  return lamp;
}

/** Colors connected patches outward from the fountain, so each color blocks others. */
function paint(town: Town, colors: number, random: () => number): void {
  const done = new Set<number>();
  const order = town.spots.map((s) => s.id).sort((a, b) => town.distance[a] - town.distance[b] || a - b);
  const largest = colors === 1 ? 99 : 4;
  let last = Math.floor(random() * colors);
  for (const start of order) {
    if (done.has(start)) continue;
    const size = colors === 1 ? largest : 2 + Math.floor(random() * (largest - 1));
    const patch = [start];
    done.add(start);
    for (let i = 0; i < patch.length && patch.length < size; i++) {
      for (const n of town.spots[patch[i]].neighbors) {
        if (patch.length < size && !done.has(n)) {
          done.add(n);
          patch.push(n);
        }
      }
    }
    const nearby = new Set(patch.flatMap((m) => town.spots[m].neighbors.filter((n) => done.has(n) && !patch.includes(n)).map((n) => town.spots[n].color)));
    const options = shuffle(Array.from({ length: colors }, (_, c) => c as Color), random).sort((a, b) => Number(nearby.has(a)) - Number(nearby.has(b)) || Number(a === last) - Number(b === last));
    last = options[0];
    for (const m of patch) town.spots[m].color = options[0];
  }
}

/** Splits the fireflies a town needs into jars. */
function bottle(town: Town, [min, max]: [number, number], random: () => number): Jar[] {
  const totals = new Map<Color, number>();
  for (const s of town.spots) totals.set(s.color, (totals.get(s.color) ?? 0) + 1);
  const jars: Jar[] = [];
  for (const [color, total] of totals) {
    for (let left = total; left > 0; ) {
      let count = Math.min(left, min + Math.floor(random() * (max - min + 1)));
      if (left - count === 1 && count < max && max > 2) count = left; // no lonely last firefly
      jars.push({ color, count });
      left -= count;
    }
  }
  return shuffle(jars, random);
}

/** Picks lanterns that cover the whole village, as far apart from each other as that number allows. */
function spreadOut(village: Village, lights: number): Village['lanterns'] {
  const sorted = [...village.lanterns].sort((a, b) => far(a, village) - far(b, village));
  const seen = sorted.map(onScreen);
  const choose = (apart: number): number[] => {
    const taken = [onScreen(village.start)];
    const out: number[] = [];
    seen.forEach((p, i) => {
      if (taken.some((t) => Math.hypot(t[0] - p[0], t[1] - p[1]) < apart)) return;
      taken.push(p);
      out.push(i);
    });
    return out;
  };
  let best = choose(APART);
  let low = APART;
  let high = APART * 5;
  for (let step = 0; step < 7 && best.length > lights; step++) {
    const middle = (low + high) / 2;
    const tried = choose(middle);
    if (tried.length >= lights) {
      best = tried;
      low = middle;
    } else high = middle;
  }
  return best.slice(0, lights).map((i) => sorted[i]);
}

const season = (number: number): Season => SEASONS[Math.floor((number - 1) / PER_SEASON) % SEASONS.length];

/** One town for a level, and its jars in no special order. */
function draft(number: number, variant: number): { level: Omit<Level, 'columns'>; jars: Jar[] } {
  const { colors, lights, cells, houses, jar } = shape(number);
  const seed = number * 1000 + variant;
  const village = makeVillage(seed, cells, houses, season(number));
  const random = rng(seed * 31 + 7);
  const near = spreadOut(village, lights);
  const spots: Spot[] = near.map((l, id) => ({ id, color: 0, kind: l.kind, x: l.x, y: l.y, z: l.z, neighbors: [] }));
  const town = makeTown(spots, link(spots, village.start));
  paint(town, colors, random);
  return { level: { number, village: { ...village, lanterns: near }, town }, jars: bottle(town, jar, random) };
}

/** Stacks jars into the three columns. `order` lists which jar goes where, as letters. */
function stack(jars: Jar[], order: number[]): Jar[][] {
  const columns: Jar[][] = [[], [], []];
  order.forEach((jar, i) => columns[i % 3].push(jars[jar]));
  return columns;
}

const write = (order: number[]): string => order.map((n) => String.fromCharCode(48 + n)).join('');
const read = (order: string): number[] => [...order].map((c) => c.charCodeAt(0) - 48);

const far = (l: { x: number; z: number }, v: Village): number => Math.hypot(l.x - v.start.x, l.z - v.start.z);

/** How many tapping patterns win. From level 3 on, none may. */
const banned = (number: number, town: Town, columns: Jar[][]): number => (number <= 2 ? 0 : patternWins(town, columns).length);

/**
 * Finds a town and a stack of jars that is fair and hard enough. It starts from a random stack and keeps swapping two jars
 * whenever that makes guessing work less often, as long as a player who plans can still earn three paws.
 * From the third level on, no fixed tapping pattern may win, such as emptying one pile after another.
 */
export function search(number: number, towns = 6, swaps = 400, games = 120): [number, string] {
  const goal = targets(number);
  let best: { pick: [number, string]; rate: number } | null = null;
  for (let variant = 0; variant < towns || !best; variant++) {
    if (variant >= 200) throw new Error(`No fair town found for level ${number}`);
    const { level: base, jars } = draft(number, variant);
    if (base.town.spots.length < shape(number).lights * 0.85 || new Set(base.town.spots.map((s) => s.color)).size < shape(number).colors) continue;
    const random = rng(number * 977 + variant);
    const fair = (order: number[]): boolean => {
      const columns = stack(jars, order);
      return solve(base.town, columns, TIDY, 3000) !== null && winRate(base.town, columns, carefulPick, 30, 3) >= goal.careful[0] - 0.08;
    };
    let order = jars.map((_, i) => i);
    for (let i = 0; i < 25 && !fair(order); i++) order = shuffle(order, random);
    if (!fair(order)) continue;
    // Other games are played at the end, so an order cannot win by luck.
    let rate = randomWinRate(base.town, stack(jars, order), games, 1);
    let patterns = banned(number, base.town, stack(jars, order));
    for (let i = 0; i < swaps && (rate > goal.random[1] * 0.75 || patterns > 0); i++) {
      const next = [...order];
      for (let k = 0; k < 1 + Math.floor(random() * 2); k++) {
        const a = Math.floor(random() * next.length);
        const b = Math.floor(random() * next.length);
        [next[a], next[b]] = [next[b], next[a]];
      }
      const columns = stack(jars, next);
      const tried = randomWinRate(base.town, columns, games, 1);
      const left = banned(number, base.town, columns);
      if (tried + left * PATTERN_COST > rate + patterns * PATTERN_COST || !fair(next)) continue;
      order = next;
      rate = tried;
      patterns = left;
    }
    const checked = randomWinRate(base.town, stack(jars, order), games * 4, 2);
    if (patterns > 0) continue;
    if (!best || (goal.random[0] > 0 ? checked > best.rate : checked < best.rate)) best = { pick: [variant, write(order)], rate: checked };
    if (best.rate >= goal.random[0] && best.rate <= goal.random[1]) break;
  }
  return best.pick;
}

const made = new Map<number, Level>();

/** Past the prepared levels, those from here on come back with other colors, another season and the piles in another order. */
const AGAIN_FROM = 100;

/** Builds a level. The search for a good town was done ahead of time by tools/find-levels.ts. */
export function level(number: number): Level {
  const known = made.get(number);
  if (known) return known;
  const built = number <= VARIANTS.length ? prepared(number) : again(number);
  made.set(number, built);
  return built;
}

function prepared(number: number): Level {
  const [variant, order] = VARIANTS[number - 1];
  const { level: base, jars } = draft(number, variant);
  return { ...base, columns: stack(jars, read(order)) };
}

/** A prepared level that looks different but is exactly as fair. */
function again(number: number): Level {
  const span = VARIANTS.length - AGAIN_FROM;
  const past = number - VARIANTS.length - 1;
  const round = Math.floor(past / span) + 1;
  return { ...recolor(AGAIN_FROM + 1 + (past % span), round, round, number), number };
}

/** A prepared level in other colors, with its piles moved around, in the season of level `seasonOf`. It is exactly as fair. */
export function recolor(from: number, shift: number, turn: number, seasonOf: number): Level {
  const { village, town, columns } = level(from);
  const { colors } = shape(from);
  const change = (c: Color): Color => ((c + shift) % colors) as Color;
  return {
    number: from,
    village: { ...village, season: season(seasonOf) },
    town: { ...town, spots: town.spots.map((s) => ({ ...s, color: change(s.color) })) },
    columns: [0, 1, 2].map((i) => columns[(i + turn) % 3].map((j) => ({ ...j, color: change(j.color) }))),
  };
}

/** The lanterns that tapping a jar would light, in order. */
export function preview(town: Town, state: GameState, column: number): number[] {
  return tap(town, state, column).events.flatMap((e) => (e.type === 'land' ? [e.spot] : []));
}
