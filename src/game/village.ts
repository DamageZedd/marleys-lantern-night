import { rng, shuffle } from './random.ts';

/** The size of one square of the tray. Each holds a house, a tree, water, or open ground. */
export const CELL = 2.4;

export type HouseKind = 'cottage' | 'cottage2' | 'bakery' | 'flowers' | 'inn' | 'clock' | 'windmill';
export type Season = 'spring' | 'summer' | 'autumn' | 'winter';
export type LanternKind = 'post' | 'house' | 'tree' | 'water';

export interface Place {
  x: number;
  z: number;
  /** Turn around the up axis, in quarter turns. */
  turn: number;
}
export interface Lantern {
  kind: LanternKind;
  x: number;
  y: number;
  z: number;
}
export interface Village {
  /** Squares along each side. */
  cells: number;
  /** Half the width of the ground. */
  half: number;
  season: Season;
  /** Water squares in order, from one edge to the other. Empty when the village is dry. */
  stream: { x: number; z: number }[];
  bridges: Place[];
  houses: (Place & { kind: HouseKind; paint: number })[];
  trees: (Place & { size: number; pine: boolean })[];
  /** The fountain lamp in the village square. It is always lit, and the light starts here. */
  start: { x: number; y: number; z: number };
  lanterns: Lantern[];
}

const SEASONS: Season[] = ['spring', 'summer', 'autumn', 'winter'];
const CLOSEST = 0.72;
const isTall = (kind: HouseKind): boolean => kind === 'clock' || kind === 'windmill';

/** Builds a village. The same seed always gives the same one. */
export function makeVillage(seed: number, cells: number, houseCount: number, season: Season = SEASONS[seed % 4]): Village {
  const random = rng(seed * 7919 + 17);
  const pick = (n: number): number => Math.floor(random() * n);
  const half = (cells * CELL) / 2;
  const center = (i: number): number => (i + 0.5) * CELL - half;
  const key = (c: number, r: number): string => `${c},${r}`;
  const used = new Set<string>();

  // The village square sits near the middle.
  const middle = Math.floor(cells / 2);
  const square = { c: Math.min(cells - 1, middle - (cells % 2 === 0 ? pick(2) : 0)), r: Math.min(cells - 1, middle - (cells % 2 === 0 ? pick(2) : 0)) };
  used.add(key(square.c, square.r));

  // A stream wanders from one side to the other, around the square.
  const water: { c: number; r: number }[] = [];
  const across = random() < 0.5;
  if (cells >= 4) {
    let lane = pick(cells);
    if (lane === (across ? square.r : square.c)) lane = (lane + 1) % cells;
    for (let step = 0; step < cells; step++) {
      water.push(across ? { c: step, r: lane } : { c: lane, r: step });
      const next = lane + pick(3) - 1;
      const blocked = next === (across ? square.r : square.c);
      if (step < cells - 1 && next !== lane && next >= 0 && next < cells && !blocked) {
        water.push(across ? { c: step, r: next } : { c: next, r: step });
        lane = next;
      }
    }
    for (const w of water) used.add(key(w.c, w.r));
  }
  // One bridge, on a straight part of the stream if there is one.
  const straight = water.filter((w, i) => {
    const a = water[i - 1];
    const b = water[i + 1];
    return a && b && (a.c === b.c || a.r === b.r);
  });
  const bridgeAt = straight[pick(Math.max(1, straight.length))];
  const bridges: Place[] = bridgeAt ? [{ x: center(bridgeAt.c), z: center(bridgeAt.r), turn: across ? 1 : 0 }] : [];

  const free = shuffle(
    Array.from({ length: cells * cells }, (_, i) => ({ c: i % cells, r: Math.floor(i / cells) })).filter((p) => !used.has(key(p.c, p.r))),
    random,
  );
  // Tall buildings stand toward the back, so they never hide the ones in front.
  const kinds: HouseKind[] = ['cottage', 'cottage2', 'bakery', 'flowers', 'inn', seed % 2 === 0 ? 'clock' : 'windmill'];
  const houses = free.slice(0, houseCount).map((p, i) => {
    const wanted = kinds[(i + pick(kinds.length)) % kinds.length];
    const kind: HouseKind = isTall(wanted) && p.c + p.r > cells - 2 ? 'cottage' : wanted;
    return { kind, x: center(p.c) + (random() - 0.5) * 0.24, z: center(p.r) + (random() - 0.5) * 0.24, turn: pick(2), paint: pick(4) };
  });
  const trees = free.slice(houseCount).flatMap((p) => {
    if (random() < 0.25) return [];
    return [{ x: center(p.c) + (random() - 0.5) * 0.5, z: center(p.r) + (random() - 0.5) * 0.5, turn: random() * 4, size: 0.8 + random() * 0.3, pine: random() < 0.4 }];
  });

  const start = { x: center(square.c), y: 1.3, z: center(square.r) };
  const lanterns: Lantern[] = [];
  const add = (kind: LanternKind, x: number, y: number, z: number): void => {
    if (Math.abs(x) > half - 0.1 || Math.abs(z) > half - 0.1) return;
    if (Math.hypot(x - start.x, z - start.z) < 0.6) return;
    if (lanterns.some((l) => Math.hypot(l.x - x, l.y - y, l.z - z) < CLOSEST)) return;
    lanterns.push({ kind, x, y, z });
  };
  for (const w of water) {
    if (bridgeAt === w) continue;
    add('water', center(w.c) - 0.45, 0.14, center(w.r) + 0.4);
    add('water', center(w.c) + 0.5, 0.14, center(w.r) - 0.45);
  }
  for (const h of houses) {
    // Only the two walls that face the camera carry lanterns.
    for (const along of [-0.62, 0.62]) {
      add('house', h.x + along, 0.85, h.z + 1.02);
      add('house', h.x + 1.02, 0.85, h.z + along);
    }
    if (!isTall(h.kind)) add('house', h.x, 2.35, h.z);
  }
  for (const t of trees) {
    add('tree', t.x + 0.5 * t.size, 1.25 * t.size, t.z + 0.5 * t.size);
    add('tree', t.x, 2.1 * t.size, t.z);
  }
  // Lamp posts stand where four dry squares meet, and around the village square.
  for (let c = 0; c <= cells; c++) {
    for (let r = 0; r <= cells; r++) {
      const wet = water.some((w) => (w.c === c || w.c === c - 1) && (w.r === r || w.r === r - 1));
      if (!wet) add('post', Math.max(-half + 0.3, Math.min(half - 0.3, c * CELL - half)), 1, Math.max(-half + 0.3, Math.min(half - 0.3, r * CELL - half)));
    }
  }
  return { cells, half, season, stream: water.map((w) => ({ x: center(w.c), z: center(w.r) })), bridges, houses, trees, start, lanterns };
}
