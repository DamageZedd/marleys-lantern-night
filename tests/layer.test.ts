import { expect, test } from 'vitest';
import { readFileSync } from 'node:fs';
import { ITEMS } from '../src/game/catalog.ts';
import { layOver } from '../src/view/layer.ts';
import { unpack } from '../src/view/outfits.ts';

interface Shape {
  points: Float32Array;
  corners: ArrayLike<number>;
}

const load = (id: string): Shape => {
  const file = readFileSync(`public/models/wear/${id}.bin`);
  const { geometry } = unpack(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer, () => 0);
  return { points: geometry.attributes.position.array as Float32Array, corners: geometry.index!.array };
};

const STEP = 0.008;
const WIDE = 100;

/** How near the front each spot is, looking straight at the chest. */
function depths({ points, corners }: Shape): Float32Array {
  const out = new Float32Array(WIDE * WIDE).fill(-9);
  for (let t = 0; t < corners.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => corners[t + k] * 3);
    const at = (i: number): [number, number] => [points[i] / STEP + WIDE / 2, (points[i + 1] - 0.5) / STEP];
    const [[ax, ay], [bx, by], [cx, cy]] = [at(a), at(b), at(c)];
    const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
    if (Math.abs(area) < 1e-9) continue;
    for (let y = Math.max(0, Math.ceil(Math.min(ay, by, cy))); y <= Math.min(WIDE - 1, Math.max(ay, by, cy)); y++) {
      for (let x = Math.max(0, Math.ceil(Math.min(ax, bx, cx))); x <= Math.min(WIDE - 1, Math.max(ax, bx, cx)); x++) {
        const u = ((x - ax) * (cy - ay) - (cx - ax) * (y - ay)) / area;
        const v = ((bx - ax) * (y - ay) - (x - ax) * (by - ay)) / area;
        if (u < 0 || v < 0 || u + v > 1) continue;
        const z = points[a + 2] * (1 - u - v) + points[b + 2] * u + points[c + 2] * v;
        if (z > 0.4) out[y * WIDE + x] = Math.max(out[y * WIDE + x], z);
      }
    }
  }
  return out;
}

/** The part of the collar that is not behind the outfit, seen from the front. */
function shown(collar: Shape, front: Float32Array): number {
  let all = 0;
  let free = 0;
  depths(collar).forEach((z, i) => {
    if (z < 0) return;
    all++;
    if (z > front[i]) free++;
  });
  return free / all;
}

test('no outfit hides a collar or its charm', () => {
  const outfits = ITEMS.filter((i) => i.slot === 'outfit').map(({ id }) => ({ id, ...load(id) })).map((o) => ({ ...o, front: depths(o) }));
  const hidden: string[] = [];
  for (const id of ['col_kaitlyn', 'col_bell', 'col_bandana', 'col_whale', 'col_pearls', 'col_butterfly']) {
    const collar = load(id);
    for (const outfit of outfits) {
      const seen = shown({ ...collar, points: layOver(collar.points, outfit.points) }, outfit.front);
      if (seen < 0.9) hidden.push(`${id} under ${outfit.id}: ${Math.round(seen * 100)}%`);
    }
  }
  expect(hidden).toEqual([]);
}, 20_000);

test('a collar stays snug where no cloth is in the way', () => {
  const { points } = load('col_kaitlyn');
  expect(layOver(points, new Float32Array(0))).toEqual(points);
  const far = Float32Array.from({ length: 300 }, (_, i) => (i % 3 === 2 ? -0.5 : 0.7));
  expect(layOver(points, far)).toEqual(points);
});
