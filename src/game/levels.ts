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

/** Lanterns this close together pass light to each other. */
const REACH = 1.6;
/** The scenery changes every few levels. */
const PER_SEASON = 5;
const SEASONS: Season[] = ['summer', 'autumn', 'winter', 'spring'];
const TRIES = 60;

/** How a level should feel, from simulated players. Random tapping wins less and less often. */
export function targets(number: number): { random: [number, number]; careful: number } {
  if (number <= 3) return { random: [0.9, 1], careful: 0.97 };
  const aim = Math.max(0.03, 0.9 * Math.exp(-(number - 4) / 11));
  return { random: [aim * 0.55, Math.min(1, aim * 1.45 + 0.03)], careful: Math.max(0.6, 0.96 - number * 0.007) };
}

/** What a level is made of. */
export function shape(number: number): { colors: number; lights: number; cells: number; houses: number; jar: [number, number] } {
  const colors = number === 1 ? 1 : number <= 3 ? 2 : number <= 7 ? 3 : number <= 14 ? 4 : 5;
  const cells = number <= 4 ? 3 : number <= 12 ? 4 : 5;
  const lights = Math.min(72, 6 + Math.round(number * 2.6));
  const houses = Math.min(9, 2 + Math.floor(number / 2.5));
  const jar: [number, number] = number <= 7 ? [2, 3] : number <= 14 ? [2, 4] : number <= 30 ? [3, 5] : [2, 4];
  return { colors, lights, cells, houses, jar };
}

/** Links lanterns that are close, then bridges any gaps by the nearest pair. */
function connect(spots: Spot[]): void {
  const parent = spots.map((_, i) => i);
  const root = (i: number): number => (parent[i] === i ? i : root(parent[i]));
  const pairs = spots
    .flatMap((a, i) => spots.slice(i + 1).map((b) => ({ a, b, d: Math.hypot(a.x - b.x, (a.y - b.y) * 0.5, a.z - b.z) })))
    .sort((p, q) => p.d - q.d);
  for (const { a, b, d } of pairs) {
    if (d > REACH && root(a.id) === root(b.id)) continue;
    parent[root(a.id)] = root(b.id);
    a.neighbors.push(b.id);
    b.neighbors.push(a.id);
  }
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

function attempt(number: number, variant: number): Level {
  const { colors, lights, cells, houses, jar } = shape(number);
  const seed = number * 1000 + variant;
  const village = makeVillage(seed, cells, houses, SEASONS[Math.floor((number - 1) / PER_SEASON) % SEASONS.length]);
  const random = rng(seed * 31 + 7);
  const near = [...village.lanterns].sort((a, b) => far(a, village) - far(b, village)).slice(0, lights);
  const spots: Spot[] = near.map((l, id) => ({ id, color: 0, kind: l.kind, x: l.x, y: l.y, z: l.z, neighbors: [] }));
  connect(spots);
  const town = makeTown(spots, spots.slice(0, 3).map((s) => s.id));
  paint(town, colors, random);
  return { number, village: { ...village, lanterns: near }, town, columns: fill(town, jar, random) };
}

const far = (l: { x: number; z: number }, v: Village): number => Math.hypot(l.x - v.start.x, l.z - v.start.z);

/** How far a level is from its target. 0 is a fit, and Infinity cannot be used. */
function miss(l: Level, games: number): number {
  const target = targets(l.number);
  const random = winRate(l.town, l.columns, randomPick, games, 1);
  const off = Math.max(0, target.random[0] - random, random - target.random[1]);
  const careful = winRate(l.town, l.columns, carefulPick, games, 1);
  const weak = Math.max(0, target.careful - careful);
  if (!solve(l.town, l.columns, 3, 4000)) return Infinity;
  return off + weak * 2;
}

/** Tries several towns and returns the first that is fair and hard enough, or the closest to it. */
export function findVariant(number: number, tries = TRIES, games = 120): number {
  let best = { variant: -1, miss: Infinity };
  for (let variant = 0; variant < tries || best.variant < 0; variant++) {
    if (variant >= TRIES * 5) throw new Error(`No fair town found for level ${number}`);
    const candidate = attempt(number, variant);
    if (candidate.town.spots.length < shape(number).lights * 0.75) continue;
    if (new Set(candidate.town.spots.map((s) => s.color)).size < shape(number).colors) continue;
    const score = miss(candidate, games);
    if (score < best.miss) best = { variant, miss: score };
    if (best.miss === 0) break;
  }
  return best.variant;
}

const made = new Map<number, Level>();

/** Builds a level. The search for a good town was done ahead of time for the listed levels, and is short for the rest. */
export function level(number: number): Level {
  const known = made.get(number);
  if (known) return known;
  const built = attempt(number, VARIANTS[number - 1] ?? findVariant(number, 6, 24));
  made.set(number, built);
  return built;
}

/** The lanterns that tapping a jar would light, in order. */
export function preview(town: Town, state: GameState, column: number): number[] {
  return tap(town, state, column).events.flatMap((e) => (e.type === 'land' ? [e.spot] : []));
}
