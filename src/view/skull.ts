import { BufferAttribute, Quaternion, Vector3 } from 'three';
import type { BufferGeometry } from 'three';

/** Where the skull sits on the last bone of the neck, and the way from the throat to the skull. y is up, z toward the nose. */
const JOINT = new Vector3(0, 1.12, 0.55);
const AWAY = new Vector3(0, 0.66, 0.75).normalize();

const smooth = (a: number, b: number, v: number): number => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** 1 for everything that is one solid piece with the skull: face, cheeks, chin and jaw. 0 for the neck. */
export function skullness(p: Vector3): number {
  return smooth(-0.115, 0.012, (p.y - JOINT.y) * AWAY.y + (p.z - JOINT.z) * AWAY.z);
}

/** Which bones a point of skin or cloth hangs on. The jaw never follows the neck, and the throat never follows the legs. */
export function attach(p: Vector3, old: ReadonlyMap<string, number>): Map<string, number> {
  const out = new Map<string, number>();
  const add = (name: string, w: number): void => {
    if (w > 0) out.set(name, (out.get(name) ?? 0) + w);
  };
  const high = smooth(0.8, 0.92, p.y);
  const throat = smooth(0.42, 0.54, p.z);
  let ears = 0;
  let rest = 0;
  for (const [name, w] of old) {
    if (name.startsWith('ear')) {
      add(name, w);
      ears += w;
    } else if (name !== 'head') rest += w;
  }
  const skull = p.y < 0.8 ? (old.get('head') ?? 0) : skullness(p) * (1 - ears);
  add('head', skull);
  const left = Math.max(0, 1 - ears - skull);
  if (rest <= 0) add(p.y < 0.8 ? 'chest' : 'neck', left);
  else
    for (const [name, w] of old) {
      if (name === 'head' || name.startsWith('ear')) continue;
      const part = (w / rest) * left;
      const limb = name.startsWith('arm') || name.startsWith('fore');
      add(name, limb ? part * (1 - high) : part);
      // At the throat that is the neck; at the shoulders it is the chest.
      if (limb) {
        add('neck', part * high * throat);
        add('chest', part * high * (1 - throat));
      }
    }
  return out;
}

/** Finds the middle of the skin around the foot of any place. How high the place lies above the skin makes no difference. Cells keep it quick. */
function footOn(surface: BufferGeometry): (p: Vector3) => Vector3 {
  const CELL = 0.06;
  const SOFT = 0.04;
  const { position } = surface.attributes;
  const cells = new Map<string, number[]>();
  const cell = (v: number): number => Math.floor(v / CELL);
  for (let i = 0; i < position.count; i++) {
    const key = `${cell(position.getX(i))},${cell(position.getY(i))},${cell(position.getZ(i))}`;
    const list = cells.get(key);
    if (list) list.push(i);
    else cells.set(key, [i]);
  }
  const q = new Vector3();
  const best = new Vector3();
  const near: [number, number][] = [];
  return (p) => {
    let least = Infinity;
    near.length = 0;
    for (let ring = 2; ring <= 5 && near.length < 12; ring++) {
      near.length = 0;
      for (let x = -ring; x <= ring; x++)
        for (let y = -ring; y <= ring; y++)
          for (let z = -ring; z <= ring; z++)
            for (const i of cells.get(`${cell(p.x) + x},${cell(p.y) + y},${cell(p.z) + z}`) ?? []) {
              const d = q.fromBufferAttribute(position, i).distanceToSquared(p);
              near.push([i, d]);
              least = Math.min(least, d);
            }
    }
    if (near.length === 0) return best.copy(p);
    best.set(0, 0, 0);
    let all = 0;
    for (const [i, d] of near) {
      const w = Math.exp((least - d) / (2 * SOFT * SOFT));
      best.addScaledVector(q.fromBufferAttribute(position, i), w);
      all += w;
    }
    return best.divideScalar(all);
  };
}

/**
 * Hangs a whole model on the right bones. With `charms`, a hard part that hung on one spot stays in one piece.
 * Clothes lie `over` a body: every layer of cloth follows the skin right below it.
 */
export function rehang(geometry: BufferGeometry, bones: string[], { charms = false, over }: { charms?: boolean; over?: BufferGeometry } = {}): void {
  const below = over ? footOn(over) : (p: Vector3): Vector3 => p;
  const { position, skinIndex, skinWeight } = geometry.attributes;
  const joints = new Uint16Array(position.count * 4);
  const weights = new Float32Array(position.count * 4);
  const p = new Vector3();
  const same = (i: number): string => [0, 1, 2, 3].map((k) => `${skinIndex.getComponent(i, k)}:${skinWeight.getComponent(i, k).toFixed(3)}`).join();
  const groups = new Map<string, { count: number; top: number }>();
  if (charms)
    for (let i = 0; i < position.count; i++) {
      const group = groups.get(same(i)) ?? { count: 0, top: i };
      group.count++;
      if (position.getY(i) > position.getY(group.top)) group.top = i;
      groups.set(same(i), group);
    }
  for (let i = 0; i < position.count; i++) {
    const old = new Map<string, number>();
    for (let k = 0; k < 4; k++) {
      const w = skinWeight.getComponent(i, k);
      const name = bones[skinIndex.getComponent(i, k)];
      if (w > 0) old.set(name, (old.get(name) ?? 0) + w);
    }
    const best = [...attach(below(p.fromBufferAttribute(position, (groups.get(same(i))?.count ?? 0) > 40 ? groups.get(same(i))!.top : i)), old)].sort((a, b) => b[1] - a[1]).slice(0, 4);
    const all = best.reduce((sum, [, w]) => sum + w, 0);
    best.forEach(([name, w], k) => {
      joints[i * 4 + k] = bones.indexOf(name);
      weights[i * 4 + k] = w / all;
    });
  }
  geometry.setAttribute('skinIndex', new BufferAttribute(joints, 4));
  geometry.setAttribute('skinWeight', new BufferAttribute(weights, 4));
}

/** How much of a turn of the head happens in the neck. */
const NECK_SHARE = 0.45;
const twist = new Quaternion();
const part = new Quaternion();
const none = new Quaternion();

/** A cat turns its head with the whole neck. Moves part of the turn there; the head keeps looking the same way. */
export function shareTurn(neck: Quaternion, head: Quaternion, headAtRest: Quaternion): void {
  twist.copy(headAtRest).invert().multiply(head);
  twist.set(0, twist.y, 0, twist.w).normalize();
  if (twist.w < 0) twist.set(0, -twist.y, 0, -twist.w);
  // The same turn, seen from the neck.
  part.copy(none.identity()).slerp(twist, NECK_SHARE).premultiply(headAtRest).multiply(none.copy(headAtRest).invert());
  neck.multiply(part);
  head.premultiply(part.invert());
}
