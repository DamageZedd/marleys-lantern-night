import { BufferAttribute, BufferGeometry, Vector3 } from 'three';
import type { MeshStandardMaterial, SkinnedMesh } from 'three';

/** Fur length on each part of the body, in the model's own units. */
const LONG: Record<string, number> = { hips: 0.034, spine: 0.032, chest: 0.050, neck: 0.050, head: 0.027, ear: 0.005, arm: 0.026, fore: 0.016, paw: 0.010, thigh: 0.034, shin: 0.021, foot: 0.013, toe: 0.010, tail0: 0.040, tail1: 0.044, tail2: 0.046, tail3: 0.046, tail4: 0.044, tail5: 0.040 };
/** Which way the hair lies on each part: x is out to the side, y up, z toward the nose. */
const LIES: Record<string, [number, number, number]> = {
  hips: [0, -0.35, -1], spine: [0, -0.25, -1], chest: [0, -0.9, -0.55], neck: [0, -0.9, -0.5], ear: [0.25, 1, 0], arm: [0, -1, -0.2], fore: [0, -1, 0], paw: [0, -0.5, 1],
  thigh: [0, -0.9, -0.5], shin: [0, -1, -0.3], foot: [0, -1, 0.1], toe: [0, -0.4, 1], tail0: [0, 0.4, -1], tail1: [0, 0.7, -0.7], tail2: [0, 1, -0.3], tail3: [0, 1, 0], tail4: [0.4, 0.9, 0], tail5: [0.6, 0.8, -0.3],
};
export const NOSE = new Vector3(0, 1.1136, 0.8808);
export const EYE = new Vector3(0.1266, 1.2308, 0.7863);

const clamp = (v: number): number => Math.min(1, Math.max(0, v));

/** From 0, where the skin is bare, to 1: eyelids, nose and lips have no long fur. */
export function furry(p: Vector3): number {
  if (p.z < 0.62 || p.y < 0.95 || p.y > 1.38) return 1;
  const eye = clamp((Math.hypot(Math.abs(p.x) - EYE.x, p.y - EYE.y) - 0.064) / 0.022);
  const nose = p.z < 0.8 ? 1 : clamp((Math.hypot(p.x / 0.052, (p.y - NOSE.y) / 0.030) - 0.92) * 1.8);
  return eye * nose;
}

/** Which way the hair at a point lies. On the face it grows away from the nose. */
export function combed(p: Vector3, parts: [string, number][], out: Vector3): Vector3 {
  out.set(0, 0, 0);
  const way = new Vector3();
  for (const [part, weight] of parts) {
    if (part === 'head') way.copy(p).sub(NOSE).setZ((p.z - NOSE.z) * 1.6 - 0.02).normalize();
    else way.set(...(LIES[part] ?? [0, -1, 0])).normalize();
    if (part === 'ear' || part.startsWith('tail4') || part.startsWith('tail5')) way.x *= Math.sign(p.x) || 1;
    out.addScaledVector(way, weight);
  }
  return out.normalize();
}

/** The parts of the body a point belongs to. */
export function partsOf(mesh: SkinnedMesh): (i: number) => [string, number][] {
  const { skinIndex, skinWeight } = mesh.geometry.attributes;
  const names = mesh.skeleton.bones.map((b) => b.name.replace(/[LR]$/, ''));
  return (i) => [0, 1, 2, 3].map((k): [string, number] => [names[skinIndex.getComponent(i, k)], skinWeight.getComponent(i, k)]).filter(([, w]) => w > 0);
}

const face = (mesh: SkinnedMesh): boolean => (mesh.material as MeshStandardMaterial).name === 'M_face';

/** How long the fur is at every point. */
export function lengths(mesh: SkinnedMesh, face: boolean): Float32Array {
  const { position, color } = mesh.geometry.attributes;
  const parts = partsOf(mesh);
  const out = new Float32Array(position.count);
  const p = new Vector3();
  for (let i = 0; i < out.length; i++) {
    p.fromBufferAttribute(position, i);
    let length = parts(i).reduce((sum, [part, w]) => sum + w * (LONG[part] ?? 0.03), 0);
    // Short, neat fur on the face.
    const muzzle = clamp((p.z - 0.70) / 0.14);
    length *= 1 - 0.70 * muzzle * (p.y > 0.95 ? 1 : 0);
    if (face) length *= 1 - 0.45 * color.getX(i);
    // Neighboring hairs clump a little.
    length *= 0.86 + 0.28 * Math.sin(p.x * 31 + Math.sin(p.y * 23) * 2) * Math.sin(p.y * 27 + p.z * 19);
    out[i] = length * furry(p);
  }
  if (!face) return out;
  // The inside of the ears is bare, pink skin; the model marks it in green. Hair next to it stays short, so none leans in.
  const bare: Vector3[] = [];
  for (let i = 0; i < out.length; i++) if (color.getY(i) > 0.25) bare.push(new Vector3().fromBufferAttribute(position, i));
  for (let i = 0; i < out.length; i++) {
    p.fromBufferAttribute(position, i);
    if (p.y < 1.3) continue;
    const near = bare.reduce((least, b) => Math.min(least, b.distanceToSquared(p)), 1);
    out[i] *= clamp((Math.sqrt(near) - 0.008) / 0.05);
  }
  return out;
}

/** Tufts of hair stand this densely: every spot of skin lies under so many of them. */
const COVER = 5;
const MOST = 20000;
const ROWS = 3;

/** Plants small tufts of hair on the skin. Each one is a short bent ribbon that carries a picture of about thirty hairs. */
export function plant(mesh: SkinnedMesh, fluff: Float32Array): BufferGeometry {
  const { position, normal, skinIndex, skinWeight } = mesh.geometry.attributes;
  const index = mesh.geometry.index!;
  const parts = partsOf(mesh);
  let seed = 11;
  const random = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const [a, b, c, ab, ac] = Array.from({ length: 5 }, () => new Vector3());
  const long = (f: number): number => f * 2.1 + 0.003;
  const wide = (f: number): number => f * 0.24 + 0.0020;
  // How many tufts each triangle gets, before rounding.
  const many: number[] = [];
  let all = 0;
  for (let i = 0; i < index.count; i += 3) {
    const at = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
    const f = (fluff[at[0]] + fluff[at[1]] + fluff[at[2]]) / 3;
    a.fromBufferAttribute(position, at[0]);
    ab.fromBufferAttribute(position, at[1]).sub(a);
    ac.fromBufferAttribute(position, at[2]).sub(a);
    const area = ab.cross(ac).length() / 2;
    // His face is painted hair by hair, so tufts only start at the cheeks.
    const painted = mesh.geometry.attributes.color && face(mesh) ? clamp((mesh.geometry.attributes.color.getX(at[0]) - 0.04) / 0.22) : 0;
    const count = f < 0.0016 || painted > random() ? 0 : (area * COVER) / (long(f) * wide(f) * 2);
    many.push(count);
    all += count;
  }
  const share = Math.min(1, MOST / all);
  const roots: { tri: number; u: number; v: number }[] = [];
  let owed = 0;
  many.forEach((count, tri) => {
    for (owed += count * share; owed >= 1; owed--) {
      const u = random();
      const v = random();
      roots.push(u + v > 1 ? { tri, u: 1 - u, v: 1 - v } : { tri, u, v });
    }
  });
  // In mixed order, a slow phone can draw only the first half and still have an even coat.
  for (let i = roots.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [roots[i], roots[j]] = [roots[j], roots[i]];
  }
  const n = roots.length * ROWS * 2;
  const out = {
    position: new Float32Array(n * 3), normal: new Float32Array(n * 3), root: new Float32Array(n * 3), along: new Float32Array(n * 3), uv: new Float32Array(n * 2), tone: new Float32Array(n),
    skinIndex: new Uint16Array(n * 4), skinWeight: new Float32Array(n * 4),
  };
  const corners = new Uint32Array(roots.length * (ROWS - 1) * 6);
  const [p, up, way, side, spot, tilt] = Array.from({ length: 6 }, () => new Vector3());
  roots.forEach(({ tri, u, v }, r) => {
    const at = [index.getX(tri * 3), index.getX(tri * 3 + 1), index.getX(tri * 3 + 2)];
    const w = [1 - u - v, u, v];
    p.set(0, 0, 0);
    up.set(0, 0, 0);
    let f = 0;
    at.forEach((k, j) => {
      p.addScaledVector(c.fromBufferAttribute(position, k), w[j]);
      up.addScaledVector(b.fromBufferAttribute(normal, k), w[j]);
      f += fluff[k] * w[j];
    });
    up.normalize();
    const nearest = at[w.indexOf(Math.max(...w))];
    combed(p, parts(nearest), way).addScaledVector(up, -way.dot(up));
    if (way.lengthSq() < 0.01) way.set(0, -1, 0).addScaledVector(up, up.y);
    way.normalize();
    side.crossVectors(up, way).normalize();
    // No two tufts lie quite the same way.
    way.addScaledVector(side, (random() - 0.5) * 0.7).normalize();
    side.crossVectors(up, way).normalize();
    const L = long(f) * (0.75 + 0.5 * random());
    const W = wide(f) * (0.8 + 0.4 * random());
    const stands = 0.28 + 0.22 * random();
    const column = Math.floor(random() * 4);
    // Short fur is darker, so the coat fades into the skin around the nose and the eyes.
    const tone = (0.86 + 0.28 * random()) * (0.45 + 0.55 * clamp((f - 0.002) / 0.022));
    tilt.copy(up).addScaledVector(side, (random() - 0.5) * 0.22).normalize();
    for (let row = 0; row < ROWS; row++) {
      const t = row / (ROWS - 1);
      for (let e = 0; e < 2; e++) {
        const i = (r * ROWS + row) * 2 + e;
        spot.copy(p).addScaledVector(way, L * t * (0.86 + 0.1 * t)).addScaledVector(up, L * stands * t * (1.35 - 0.75 * t) - 0.0025 * (1 - t)).addScaledVector(side, (e - 0.5) * 2 * W * (0.9 + 0.25 * t));
        spot.toArray(out.position, i * 3);
        p.toArray(out.root, i * 3);
        tilt.toArray(out.normal, i * 3);
        way.toArray(out.along, i * 3);
        out.uv.set([(column + 0.03 + 0.94 * e) / 4, 0.996 - 0.985 * t], i * 2);
        out.tone[i] = tone;
        for (let k = 0; k < 4; k++) {
          out.skinIndex[i * 4 + k] = skinIndex.getComponent(nearest, k);
          out.skinWeight[i * 4 + k] = skinWeight.getComponent(nearest, k);
        }
      }
    }
    for (let row = 0; row < ROWS - 1; row++) {
      const q = (r * ROWS + row) * 2;
      corners.set([q, q + 1, q + 3, q, q + 3, q + 2], (r * (ROWS - 1) + row) * 6);
    }
  });
  const geometry = new BufferGeometry();
  for (const [name, size] of [['position', 3], ['normal', 3], ['root', 3], ['along', 3], ['uv', 2], ['tone', 1], ['skinIndex', 4], ['skinWeight', 4]] as const) geometry.setAttribute(name, new BufferAttribute(out[name], size));
  geometry.setIndex(new BufferAttribute(corners, 1));
  return geometry;
}
