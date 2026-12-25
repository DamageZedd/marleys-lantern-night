import { carefulPick, randomPick, solve, winRate } from './players.ts';
import { rng, shuffle } from './random.ts';
import { makeTown, tap } from './rules.ts';
import type { Color, GameState, Jar, Spot, Town } from './types.ts';
import { makeVillage } from './village.ts';
import { VARIANTS } from './variants.ts';
import type { Season, Village } from './village.ts';

export interface Level {
  /** Starts at 1 and never ends. */
  number: number;
  village: Village;
  town: Town;
  columns: Jar[][];
}

/** Lanterns are at least this far apart as the player sees them. */
const APART = 0.8;
/** With no more groups waiting than this, a level can still earn three paws. */
const TIDY = 2;
/** The scenery changes every few levels. */
const PER_SEASON = 5;
const SEASONS: Season[] = ['summer', 'autumn', 'winter', 'spring'];

/** How a level should feel, from simulated players. Random tapping soon stops working, and later even careful tapping without a plan often fails. */
export function targets(number: number): { random: [number, number]; careful: [number, number] } {
  if (number <= 2) return { random: [0.9, 1], careful: [0.95, 1] };
  const most = Math.max(0.05, 0.62 * Math.exp(-(number - 3) / 6));
  return { random: [0, most], careful: [Math.max(0.5, 0.97 - number * 0.02), Math.max(0.85, 1.1 - number * 0.02)] };
}

/** What a level is made of. */
export function shape(number: number): { colors: number; lights: number; cells: number; houses: number; jar: [number, number] } {
  const colors = number <= 2 ? number : number === 3 ? 3 : number <= 7 ? 4 : 5;
  const cells = number <= 3 ? 3 : number <= 10 ? 4 : 5;
  const lights = Math.min(48, number <= 2 ? 6 + number * 3 : 10 + Math.round(number * 2.2));
  const houses = Math.min(9, 2 + Math.floor(number / 2.5));
  const jar: [number, number] = number <= 2 ? [2, 3] : number <= 9 ? [1, 3] : number <= 24 ? [2, 3] : [1, 4];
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

function fill(town: Town, [min, max]: [number, number], random: () => number): Jar[][] {
  const totals = new Map<Color, number>();
  for (const s of town.spots) totals.set(s.color, (totals.get(s.color) ?? 0) + 1);
  const jars: Jar[] = [];
  for (const [color, total] of totals) {
    for (let left = total; left > 0; ) {
      let count = Math.min(left, min + Math.floor(random() * (max - min + 1)));
      if (left - count === 1 && count < max) count = left; // no lonely last firefly
      jars.push({ color, count });
      left -= count;
    }
  }
  const columns: Jar[][] = [[], [], []];
  shuffle(jars, random).forEach((jar, i) => columns[i % 3].push(jar));
  return columns;
}

/** Makes one version of a level. `variant` picks the town, and `order` how its jars are stacked. */
function attempt(number: number, variant: number, order: number): Level {
  const { colors, lights, cells, houses, jar } = shape(number);
  const seed = number * 1000 + variant;
  const village = makeVillage(seed, cells, houses, SEASONS[Math.floor((number - 1) / PER_SEASON) % SEASONS.length]);
  const random = rng(seed * 31 + 7);
  const near: typeof village.lanterns = [];
  const taken = [onScreen(village.start)];
  for (const l of [...village.lanterns].sort((a, b) => far(a, village) - far(b, village))) {
    const [across, up] = onScreen(l);
    if (near.length === lights || taken.some((t) => Math.hypot(t[0] - across, t[1] - up) < APART)) continue;
    taken.push([across, up]);
    near.push(l);
  }
  const spots: Spot[] = near.map((l, id) => ({ id, color: 0, kind: l.kind, x: l.x, y: l.y, z: l.z, neighbors: [] }));
  const town = makeTown(spots, link(spots, village.start));
  paint(town, colors, random);
  return { number, village: { ...village, lanterns: near }, town, columns: fill(town, jar, rng(seed * 131 + order)) };
}

const far = (l: { x: number; z: number }, v: Village): number => Math.hypot(l.x - v.start.x, l.z - v.start.z);

/** How far a level is from its target. 0 is a fit, and Infinity cannot be used. Stops early when it cannot beat `best`. */
function miss(l: Level, games: number, best: number): number {
  const target = targets(l.number);
  let off = 0;
  // Each round plays different games, so a level cannot pass by luck.
  for (const [round, n] of [games / 4, games, games * 3].entries()) {
    const random = winRate(l.town, l.columns, randomPick, n, round + 1);
    off = Math.max(off * (round === 2 ? 1 : 0), Math.max(0, target.random[0] - random, random - target.random[1]) * 2);
    if (off - [0.3, 0.06, 0][round] >= best) return Infinity;
  }
  if (!solve(l.town, l.columns, TIDY, 4000)) return Infinity;
  const careful = winRate(l.town, l.columns, carefulPick, games / 2, 1);
  return off + Math.max(0, target.careful[0] - careful, (careful - target.careful[1]) * 0.5);
}

/** Tries several towns, each with several stacks of jars. Returns the first that is fair and hard enough, or the closest to it. */
/** Whether the level that is listed now is as hard as it should be. */
export function isFit(number: number): boolean {
  const listed = VARIANTS[number - 1];
  return listed !== undefined && miss(attempt(number, ...listed), 160, Infinity) < 0.03;
}

export function findVariant(number: number, towns = 10, orders = 220, games = 160): [number, number] {
  let best: { pick: [number, number]; miss: number } = { pick: [-1, 0], miss: Infinity };
  const { lights, colors } = shape(number);
  for (let order = 0; order < orders || best.pick[0] < 0; order++) {
    if (order >= 400) throw new Error(`No fair town found for level ${number}`);
    for (let variant = 0; variant < towns && best.miss > 0; variant++) {
      const candidate = attempt(number, variant, order);
      if (candidate.town.spots.length < lights * 0.85 || new Set(candidate.town.spots.map((s) => s.color)).size < colors) continue;
      const score = miss(candidate, games, best.miss);
      if (score < best.miss) best = { pick: [variant, order], miss: score };
    }
    if (best.miss === 0) break;
  }
  return best.pick;
}

const made = new Map<number, Level>();

/** Builds a level. The search for a good town was done ahead of time for the listed levels, and is short for the rest. */
export function level(number: number): Level {
  const known = made.get(number);
  if (known) return known;
  const [variant, order] = VARIANTS[number - 1] ?? findVariant(number, 3, 8, 24);
  const built = attempt(number, variant, order);
  made.set(number, built);
  return built;
}

/** The lanterns that tapping a jar would light, in order. */
export function preview(town: Town, state: GameState, column: number): number[] {
  return tap(town, state, column).events.flatMap((e) => (e.type === 'land' ? [e.spot] : []));
}
