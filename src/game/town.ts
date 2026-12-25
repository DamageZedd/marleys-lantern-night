import { makeTown } from './rules.ts';
import type { Color, Spot, SpotKind, Town } from './types.ts';

/** How far down the camera looks at the tray, in radians. */
export const VIEW_PITCH = (38 * Math.PI) / 180;
/** The tray is a square seen corner first. This is the distance from its center to a corner. */
export const TRAY = 6.3;

export type HouseKind = 'cottage' | 'tall' | 'bakery' | 'tower';

interface WindowSlot {
  /** Along the wall, from its center. */
  u: number;
  y: number;
  side: boolean;
}

export interface HouseShape {
  width: number;
  height: number;
  depth: number;
  /** Roof height above the walls. */
  rise: number;
  windows: WindowSlot[];
}

const wall = (side: boolean, rows: [number, number[]][]): WindowSlot[] =>
  rows.flatMap(([y, us]) => us.map((u) => ({ u, y, side })));

/** The Blender models are built from these same numbers. */
export const SHAPES: Record<HouseKind, HouseShape> = {
  cottage: {
    width: 1.7, height: 1.15, depth: 1.6, rise: 1,
    windows: [...wall(false, [[0.58, [-0.54, 0.54]], [1.42, [0]]]), ...wall(true, [[0.58, [-0.48, 0, 0.48]]])],
  },
  tall: {
    width: 1.8, height: 1.95, depth: 1.6, rise: 1,
    windows: [
      ...wall(false, [[0.58, [-0.58, 0.58]], [1.4, [-0.5, 0, 0.5]], [2.22, [0]]]),
      ...wall(true, [[0.58, [-0.42, 0.42]], [1.38, [-0.48, 0, 0.48]]]),
    ],
  },
  bakery: {
    width: 2, height: 1.2, depth: 1.6, rise: 1,
    windows: [
      ...wall(false, [[0.56, [-0.76, -0.42, 0.42, 0.76]], [1.46, [0]]]),
      ...wall(true, [[0.58, [-0.48, 0, 0.48]]]),
    ],
  },
  tower: {
    width: 1.25, height: 2.55, depth: 1.25, rise: 1.3,
    windows: [
      ...wall(false, [[0.58, [-0.4, 0.4]], [1.2, [-0.26, 0.26]], [1.76, [-0.26, 0.26]]]),
      ...wall(true, [[0.58, [0]], [1.2, [0]], [1.76, [0]]]),
    ],
  },
};

export interface House {
  id: number;
  kind: HouseKind;
  x: number;
  z: number;
  /** Positive turns the front toward the right. */
  yaw: number;
}

const TURN = Math.PI / 4;

export const HOUSES: House[] = (
  [
    ['tower', 0, -4.5, 1],
    ['tall', -2.05, -3.15, 1],
    ['tall', 2.1, -3.2, -1],
    ['cottage', -4.5, -0.45, 1],
    ['tall', 4.3, -1.35, -1],
    ['bakery', -3.25, 2, 1],
    ['cottage', 3.35, 1.95, -1],
    ['cottage', -1.3, 3.55, 1],
    ['cottage', 1.35, 3.6, -1],
  ] as [HouseKind, number, number, number][]
).map(([kind, x, z, side], id) => ({ id, kind, x, z, yaw: side * TURN }));

/** The fountain in the middle of the village, where the light begins. */
export const LAMP = { x: 0, y: 0.95, z: -0.9 };

export const TREES: { x: number; z: number; size: number; pine: boolean }[] = [
  { x: -1.05, z: -4.6, size: 0.8, pine: true },
  { x: 1.25, z: -4.55, size: 0.85, pine: false },
  { x: -3.45, z: -2.35, size: 0.8, pine: false },
  { x: 3.45, z: -2.5, size: 0.75, pine: true },
  { x: -5.55, z: -0.1, size: 0.6, pine: true },
  { x: 5.5, z: -0.35, size: 0.65, pine: false },
  { x: -4.55, z: 1.25, size: 0.65, pine: false },
  { x: 4.6, z: 1.15, size: 0.6, pine: true },
  { x: 0.05, z: 4.35, size: 0.6, pine: false },
  { x: -2.35, z: 3.2, size: 0.55, pine: true },
];

/** The middle of the stream, from one edge of the tray to the other. */
export const STREAM: [number, number][] = [
  [6, 0.3], [4.6, 0.3], [2.9, 0.35], [1.5, 1.3], [0, 1.75], [-1.3, 1.25], [-2.35, 0], [-3.1, -1.3], [-4.3, -2],
];

export const LAMP_POSTS: [number, number][] = [
  [-1.25, -0.2], [1.25, -0.2], [-1.15, -1.95], [1.15, -1.95], [0, 2.75], [-2.75, 0.95],
  [2.6, 1.35], [3.05, -0.55], [-3.35, -0.75], [-0.05, -3.05], [-2.1, 2.55], [2.35, 3.05],
];
export const POST_HEIGHT = 0.95;

/** Tall poles that carry strings of bulbs. */
export const POLES: [number, number][] = [
  [-1.9, 0.6], [0, 1.05], [1.95, 0.55], [1.9, -1.65], [-1.9, -1.55], [-3.75, 0.55], [3.6, 0.75], [0.05, 3.1],
];
export const POLE_HEIGHT = 1.75;
const POLE_PAIRS = [[0, 1], [1, 2], [2, 3], [3, 4], [4, 0], [0, 5], [2, 6], [1, 7]];

const FLOWER_BEDS: [number, number][][] = [
  [[-0.75, 0.25], [-0.4, 0.45], [0.4, 0.45], [0.75, 0.25]],
  [[-0.55, 5.3], [-0.2, 5.55], [0.2, 5.55], [0.55, 5.3], [0, 5.15]],
  [[-2.95, 3.05], [-2.6, 3.3], [-2.25, 3.65], [-1.95, 4]],
  [[2.95, 3.05], [2.6, 3.4], [2.25, 3.75], [1.95, 4.05]],
  [[-5.35, 0.7], [-5, 1], [-4.65, 1.95], [-4.25, 1.75]],
  [[5.35, 0.65], [5.0, 0.95], [4.55, 1.55], [4.2, 1.7]],
  [[-1.3, 5], [-0.95, 4.95], [-1.55, 4.65], [1.3, 5], [0.95, 4.95], [1.6, 4.65]],
  [[0.6, -2.9], [0.6, -2.5], [-0.6, -2.5], [-0.65, -2.9]],
  [[-3.2, -0.2], [-3.05, 0.2], [2.4, -0.5], [2.45, -0.9]],
  [[5.4, -0.75], [5.65, -0.35], [3.4, -0.2], [3.75, -0.35]],
  [[-0.7, 2.3], [-0.4, 2.45], [0.45, 2.4], [0.75, 2.25], [1.95, 1.95], [2.15, 1.7]],
  [[-1.6, 2.2], [-1.85, 1.9], [-2.15, 1.55]],
];

const CLUSTER_SIZES = [5, 3, 7, 4, 6, 8, 3, 5];
const COLORS = 5;
const CLOSEST = 0.17;
const COS = Math.cos(VIEW_PITCH);
const SIN = Math.sin(VIEW_PITCH);

/** Whether a house stands between a point and the camera. */
export function hiddenByHouse(x: number, y: number, z: number, own: number | null = null): boolean {
  return HOUSES.some((h) => {
    if (h.id === own) return false;
    const s = SHAPES[h.kind];
    for (let t = 0.1; t < 9; t += 0.06) {
      const py = y + t * SIN;
      const pz = z + t * COS;
      const dx = x - h.x;
      const dz = pz - h.z;
      const side = Math.abs(dx * Math.cos(h.yaw) - dz * Math.sin(h.yaw));
      const front = Math.abs(dx * Math.sin(h.yaw) + dz * Math.cos(h.yaw));
      const roof = py < s.height ? 0 : (py - s.height) / s.rise;
      if (roof < 1 && side < (s.width / 2 + 0.15) * (1 - roof) && front < s.depth / 2 + 0.15) return true;
    }
    return false;
  });
}

function build(): { town: Town; strings: number[][] } {
  const spots: Spot[] = [];

  const add = (kind: SpotKind, x: number, y: number, z: number, yaw = 0, house: number | null = null): number => {
    spots.push({ id: spots.length, color: 0, kind, x, y, z, yaw, neighbors: [], house });
    return spots.length - 1;
  };
  /** Adds a spot only where it can be seen and touches no other. */
  const offer = (kind: SpotKind, x: number, y: number, z: number): number[] => {
    const v = y * COS - z * SIN;
    const crowded = spots.some((s) => Math.hypot(s.x - x, s.y * COS - s.z * SIN - v) < CLOSEST);
    return crowded || hiddenByHouse(x, y, z) ? [] : [add(kind, x, y, z)];
  };
  const link = (a: number, b: number): void => {
    if (a === b || spots[a].neighbors.includes(b)) return;
    spots[a].neighbors.push(b);
    spots[b].neighbors.push(a);
  };
  const chain = (ids: number[]): number[] => {
    for (let i = 1; i < ids.length; i++) link(ids[i - 1], ids[i]);
    return ids;
  };

  const groups: number[][] = [];

  for (const h of HOUSES) {
    const shape = SHAPES[h.kind];
    // The camera sees the front and one side wall.
    const sideTurn = h.yaw > 0 ? -Math.PI / 2 : Math.PI / 2;
    const corner = h.yaw > 0 ? -1 : 1;
    const ids = shape.windows.map((w) => {
      const facing = h.yaw + (w.side ? sideTurn : 0);
      const out = (w.side ? shape.width : shape.depth) / 2 + 0.04;
      const x = h.x + Math.sin(facing) * out + Math.cos(facing) * w.u;
      const z = h.z + Math.cos(facing) * out - Math.sin(facing) * w.u;
      return add('window', x, w.y, z, facing, h.id);
    });
    shape.windows.forEach((a, i) => {
      shape.windows.forEach((b, j) => {
        if (j <= i) return;
        const near = Math.hypot(a.u - b.u, a.y - b.y) < 1.1;
        const aroundCorner = a.side !== b.side && Math.abs(a.y - b.y) < 0.1;
        const front = a.side ? b : a;
        const side = a.side ? a : b;
        const meet = Math.sign(front.u) === corner && Math.sign(side.u) !== corner;
        if (a.side === b.side ? near : aroundCorner && meet) link(ids[i], ids[j]);
      });
    });
    groups.push(ids);
  }

  const posts = LAMP_POSTS.map(([x, z]) => add('lantern', x, POST_HEIGHT, z));
  posts.forEach((id) => groups.push([id]));

  const strings = POLE_PAIRS.map(([a, b]) => {
    const [ax, az] = POLES[a];
    const [bx, bz] = POLES[b];
    const count = Math.max(5, Math.round(Math.hypot(bx - ax, (bz - az) * SIN) / 0.22) - 1);
    const ids: number[] = [];
    for (let i = 0; i < count; i++) {
      const t = (i + 1) / (count + 1);
      ids.push(
        ...offer('bulb', ax + (bx - ax) * t, POLE_HEIGHT - Math.sin(t * Math.PI) * 0.34, az + (bz - az) * t),
      );
    }
    groups.push(chain(ids));
    return ids;
  });

  // Little lights hang in the trees.
  for (const tree of TREES) {
    const ids = [
      [-0.5, 0.95, 0.62], [0.08, 0.8, 0.85], [0.55, 1.05, 0.55], [-0.12, 1.4, 0.6], [0.3, 1.6, 0.3],
    ].flatMap(([dx, y, dz]) => {
      const narrow = tree.pine ? 1.15 - y * 0.42 : 1;
      return offer('bulb', tree.x + dx * tree.size * narrow, y * tree.size + 0.15, tree.z + dz * tree.size * narrow);
    });
    if (ids.length > 0) groups.push(chain(ids));
  }

  // Glowing flowers grow in the gardens, and lilies float on the stream.
  for (const bed of FLOWER_BEDS) {
    const ids = bed.flatMap(([x, z]) => offer('flower', x, 0.2, z));
    if (ids.length > 0) groups.push(chain(ids));
  }
  const lilies = STREAM.slice(1).flatMap(([x, z], i) => {
    const [px, pz] = STREAM[i];
    return [0.3, 0.72].flatMap((t) => offer('flower', px + (x - px) * t, 0.02, pz + (z - pz) * t + (t - 0.5) * 0.3));
  });
  groups.push(chain(lilies));

  connect(spots, groups, link);

  const nearLamp = [...spots]
    .filter((s) => s.kind !== 'window')
    .sort((a, b) => reach(a, LAMP) - reach(b, LAMP))
    .slice(0, 2)
    .map((s) => s.id);
  const town = makeTown(spots, nearLamp);
  paint(town);
  return { town, strings };
}

const reach = (a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }): number =>
  Math.hypot(a.x - b.x, (a.y - b.y) * 0.6, a.z - b.z);

/** Joins every group to its nearest neighbor group, then joins whatever is still apart. */
function connect(spots: Spot[], groups: number[][], link: (a: number, b: number) => void): void {
  const parent = groups.map((_, i) => i);
  const root = (i: number): number => (parent[i] === i ? i : root(parent[i]));
  const pairs: { a: number; b: number; ga: number; gb: number; d: number }[] = [];
  groups.forEach((first, ga) => {
    groups.forEach((second, gb) => {
      if (gb <= ga) return;
      let best = { a: -1, b: -1, ga, gb, d: Infinity };
      for (const a of first) {
        for (const b of second) {
          const d = reach(spots[a], spots[b]);
          if (d < best.d) best = { a, b, ga, gb, d };
        }
      }
      pairs.push(best);
    });
  });
  pairs.sort((p, q) => p.d - q.d);
  for (const p of pairs) {
    if (root(p.ga) === root(p.gb)) continue;
    parent[root(p.ga)] = root(p.gb);
    link(p.a, p.b);
  }
}

/** Colors connected clusters outward from the lamp, so each color blocks others. */
function paint(town: Town): void {
  const done = new Set<number>();
  const order = town.spots.map((s) => s.id).sort((a, b) => town.distance[a] - town.distance[b] || a - b);
  let cluster = 0;
  for (const start of order) {
    if (done.has(start)) continue;
    const size = CLUSTER_SIZES[cluster % CLUSTER_SIZES.length];
    const members = [start];
    done.add(start);
    for (let i = 0; i < members.length && members.length < size; i++) {
      for (const n of town.spots[members[i]].neighbors) {
        if (members.length < size && !done.has(n)) {
          done.add(n);
          members.push(n);
        }
      }
    }
    const nearby = new Set<number>();
    for (const m of members) {
      for (const n of town.spots[m].neighbors) {
        if (done.has(n) && !members.includes(n)) nearby.add(town.spots[n].color);
      }
    }
    let color = cluster % COLORS;
    for (let i = 0; i < COLORS && nearby.has(color); i++) color = (color + 1) % COLORS;
    for (const m of members) town.spots[m].color = color as Color;
    cluster++;
  }
}

const first = build();

/** Bulb ids along each string. */
export const STRINGS: number[][] = first.strings;
export const STRING_ENDS: [number, number][] = POLE_PAIRS.map(([a, b]) => [a, b]);

export function firstTown(): Town {
  return first.town;
}
