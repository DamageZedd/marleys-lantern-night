import { makeTown } from './rules.ts';
import type { Color, Spot, SpotKind, Town } from './types.ts';

export interface House {
  id: number;
  /** Center of the house. */
  x: number;
  z: number;
  width: number;
  height: number;
  depth: number;
}

/** Three houses in front, three taller ones behind. */
export const HOUSES: House[] = [
  { id: 0, x: -3.3, z: 0.6, width: 2.6, height: 2.6, depth: 1.6 },
  { id: 1, x: 0, z: 0.6, width: 2.6, height: 2.6, depth: 1.6 },
  { id: 2, x: 3.3, z: 0.6, width: 2.6, height: 2.6, depth: 1.6 },
  { id: 3, x: -3.5, z: -1.8, width: 2.4, height: 6.2, depth: 1.6 },
  { id: 4, x: -0.15, z: -1.8, width: 2.4, height: 6.2, depth: 1.6 },
  { id: 5, x: 3.3, z: -1.8, width: 2.4, height: 6.2, depth: 1.6 },
];

export const LAMP = { x: -1.65, y: 0.9, z: 1.8 };

const STAR_Z = -4;

/** The sitting cat, drawn as one closed outline from the left foot. */
const CAT_OUTLINE: [number, number][] = [
  [-1.0, 8.2], [-1.15, 8.7], [-1.0, 9.2], [-0.75, 9.65], [-0.6, 10.0], [-0.85, 10.35],
  [-0.9, 10.8], [-1.0, 11.3], [-1.05, 11.8], [-0.7, 11.55], [-0.4, 11.25], [0, 11.2],
  [0.4, 11.25], [0.7, 11.55], [1.05, 11.8], [1.0, 11.3], [0.9, 10.8], [0.85, 10.35],
  [0.6, 10.0], [0.75, 9.65], [1.0, 9.2], [1.15, 8.7], [1.0, 8.2], [0.5, 8.1], [0, 8.1], [-0.5, 8.1],
];
const CAT_TAIL: [number, number][] = [[1.4, 8.25], [1.8, 8.5], [1.95, 9.0], [1.75, 9.4]];
const CAT_FACE: [number, number][] = [[-0.38, 10.75], [0.38, 10.75], [0, 10.45]];

const CLUSTER_SIZES = [5, 3, 7, 4, 6, 8, 3, 5];
const COLORS = 5;

function build(): { town: Town; constellation: [number, number][] } {
  const spots: Spot[] = [];

  const add = (kind: SpotKind, x: number, y: number, z: number, house: number | null = null): number => {
    spots.push({ id: spots.length, color: 0, kind, x, y, z, neighbors: [], house });
    return spots.length - 1;
  };
  const link = (a: number, b: number): void => {
    if (spots[a].neighbors.includes(b)) return;
    spots[a].neighbors.push(b);
    spots[b].neighbors.push(a);
  };
  const chain = (ids: number[]): void => {
    for (let i = 1; i < ids.length; i++) link(ids[i - 1], ids[i]);
  };

  /** Windows by row (bottom first), then by column. */
  const windows = HOUSES.map((h) => {
    const front = h.id < 3;
    const columns = front ? 6 : 5;
    const pitch = front ? 0.38 : 0.42;
    const base = front ? 0.5 : 4.15;
    const rows: number[][] = [];
    for (let r = 0; r < 5; r++) {
      const row: number[] = [];
      for (let c = 0; c < columns; c++) {
        const x = h.x + (c - (columns - 1) / 2) * pitch;
        row.push(add('window', x, base + r * 0.42, h.z + h.depth / 2 + 0.03, h.id));
      }
      chain(row);
      if (r > 0) row.forEach((id, c) => link(id, rows[r - 1][c]));
      rows.push(row);
    }
    return rows;
  });

  // Two lanterns stand in front of each front house.
  const ground = [-4.0, -2.35, -0.8, 0.8, 2.6, 4.0].map((x) => add('lantern', x, 0.16, 1.9));
  ground.forEach((id, i) => {
    const row = windows[Math.floor(i / 2)][0];
    link(id, row[i % 2 === 0 ? 1 : 4]);
  });
  link(ground[1], ground[2]);
  link(ground[3], ground[4]);

  // Lanterns hang in the trees between the front houses.
  [-1.65, 1.65].forEach((x, i) => {
    const tree = [1.45, 1.85, 2.25].map((y, j) => add('lantern', x + (j - 1) * 0.12, y, 0.9));
    chain(tree);
    link(tree[0], windows[i][2][5]);
    link(tree[2], windows[i + 1][3][0]);
  });

  const string = (fromX: number, toX: number, y: number, sag: number, z: number): number[] => {
    const ids = Array.from({ length: 14 }, (_, i) => {
      const t = i / 13;
      return add('bulb', fromX + (toX - fromX) * t, y - Math.sin(t * Math.PI) * sag, z);
    });
    chain(ids);
    return ids;
  };

  const lowLeft = string(-4.6, -0.25, 3.3, 0.35, 1.6);
  const lowRight = string(0.25, 4.6, 3.3, 0.35, 1.6);
  link(lowLeft[0], windows[0][4][1]);
  link(lowLeft[13], windows[1][4][1]);
  link(lowRight[0], windows[1][4][4]);
  link(lowRight[13], windows[2][4][4]);
  link(lowLeft[4], windows[3][0][2]);
  link(lowLeft[12], windows[4][0][1]);
  link(lowRight[9], windows[5][0][2]);

  const highLeft = string(-4.4, -0.35, 7.3, 0.3, -0.7);
  const highRight = string(0.05, 4.3, 7.3, 0.3, -0.7);
  link(highLeft[2], windows[3][4][1]);
  link(highLeft[12], windows[4][4][1]);
  link(highRight[2], windows[4][4][4]);
  link(highRight[11], windows[5][4][3]);

  const chimneys = [-4.1, 0, 4.0].map((x) => add('lantern', x, 7.72, -1.8));
  link(chimneys[0], highLeft[1]);
  link(chimneys[1], highLeft[13]);
  link(chimneys[1], highRight[0]);
  link(chimneys[2], highRight[12]);

  const star = ([x, y]: [number, number]): number => add('star', x, y, STAR_Z);
  const outline = CAT_OUTLINE.map(star);
  const tail = CAT_TAIL.map(star);
  const [eyeL, eyeR, nose] = CAT_FACE.map(star);
  chain(outline);
  link(outline[outline.length - 1], outline[0]);
  chain([outline[22], ...tail]);
  link(eyeL, outline[6]);
  link(eyeR, outline[16]);
  link(eyeL, nose);
  link(eyeR, nose);
  link(chimneys[1], outline[24]);

  /** Loose stars on both sides of the cat, nudged so they do not look like a grid. */
  const field = (left: number): number[][] =>
    Array.from({ length: 5 }, (_, r) =>
      Array.from({ length: 3 }, (_, c) => {
        const x = left + c * 0.95 + Math.sin(r * 2.3 + c * 1.7) * 0.22;
        const y = 8.35 + r * 0.8 + Math.cos(r * 1.9 + c * 2.9) * 0.2;
        return add('star', x, y, STAR_Z);
      }),
    );
  for (const [stars, chimney, near] of [
    [field(-4.6), chimneys[0], outline[1]],
    [field(2.65), chimneys[2], tail[2]],
  ] as const) {
    stars.forEach((row, r) => {
      chain(row);
      if (r > 0) link(row[r % 3], stars[r - 1][r % 3]);
    });
    link(chimney, stars[0][1]);
    link(near, stars[1][near === outline[1] ? 2 : 0]);
  }

  const town = makeTown(spots, [ground[1], ground[2]]);
  paint(town);
  const constellation: [number, number][] = [];
  outline.forEach((id, i) => constellation.push([id, outline[(i + 1) % outline.length]]));
  [outline[22], ...tail].forEach((id, i, all) => {
    if (i > 0) constellation.push([all[i - 1], id]);
  });
  constellation.push([eyeL, nose], [eyeR, nose]);
  return { town, constellation };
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

export const CONSTELLATION: [number, number][] = first.constellation;

export function firstTown(): Town {
  return first.town;
}
