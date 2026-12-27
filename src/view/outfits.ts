import { BufferAttribute, BufferGeometry, Color, DoubleSide, Mesh, MeshStandardMaterial, SkinnedMesh } from 'three';
import type { Object3D } from 'three';
import { BY_ID } from '../game/catalog.ts';
import type { Item, Pattern, Slot } from '../game/catalog.ts';
import { SLOTS } from '../game/wardrobe.ts';
import type { Worn } from '../game/wardrobe.ts';
import { Fur } from './fur.ts';
import { layOver } from './layer.ts';
import type { Actor } from './models.ts';
import { rehang } from './skull.ts';

const PATTERNS: Pattern[] = ['plain', 'stripes', 'dots', 'plaid', 'hearts', 'stars', 'zigzag', 'leopard', 'flowers', 'checks', 'rainbow', 'galaxy'];
/** Lays the pattern flat around each kind of clothing. The model faces +z, and y points up. */
const FLAT: Record<Slot, string> = {
  hat: 'vec2(atan(vRest.x, vRest.z - 0.64) * 0.17, vRest.y)',
  collar: 'vec2(atan(vRest.x, (vRest.y - 1.005) * 0.50 - (vRest.z - 0.52) * 0.87) * 0.29, (vRest.z - 0.52) * 0.50 + (vRest.y - 1.005) * 0.87)',
  outfit: 'vec2(atan(vRest.x, vRest.y - 0.84) * 0.27, vRest.z)',
  shoes: 'vec2(abs(vRest.x) - 0.15, vRest.y - fract(vRest.z * 0.0) - vRest.z * 0.75)',
};
const PATTERN_SIZE: Record<Slot, number> = { hat: 0.075, collar: 0.05, outfit: 0.105, shoes: 0.062 };

const PATTERN_CODE = `
  float hash21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float soft(float d, float w) { return 1.0 - smoothstep(-w, w, d); }
  float noise2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash21(i), hash21(i + vec2(1, 0)), f.x), mix(hash21(i + vec2(0, 1)), hash21(i + vec2(1, 1)), f.x), f.y); }
  vec3 patterned(vec2 uv, vec3 a, vec3 b, vec3 c) {
    float w = 0.75 * max(fwidth(uv.y), 0.002);
    vec2 row = vec2(uv.x + 0.5 * mod(floor(uv.y), 2.0), uv.y), cell = fract(row) - 0.5;
    #if PATTERN == 1
      return mix(a, b, soft(abs(fract(uv.y * 0.55) - 0.5) - 0.25, w * 0.55));
    #elif PATTERN == 2
      return mix(a, b, soft(length(cell) - 0.25, w));
    #elif PATTERN == 3
      vec2 q = abs(fract(uv * 0.5) - 0.5);
      vec3 p = mix(a, a * 0.55, 0.62 * soft(q.x - 0.13, w)); p = mix(p, p * 0.55, 0.62 * soft(q.y - 0.13, w));
      p = mix(p, b, 0.85 * max(soft(abs(q.x - 0.30) - 0.022, w * 0.6), soft(abs(q.y - 0.30) - 0.022, w * 0.6)));
      return mix(p, c, 0.8 * max(soft(abs(q.x - 0.44) - 0.012, w * 0.6), soft(abs(q.y - 0.44) - 0.012, w * 0.6)));
    #elif PATTERN == 4
      vec2 h = cell * 2.5; h.y = h.y + 0.22; h.x = abs(h.x);
      float d = length(vec2(h.x, h.y - 0.62 * sqrt(h.x + 0.0001))) - 0.52;
      return mix(a, b, soft(d, w * 2.4));
    #elif PATTERN == 5
      float g = atan(cell.x, cell.y), r = length(cell), s = cos(floor(0.5 + g / 1.2566) * 1.2566 - g) * r;
      float d = mix(r, s, 1.6) - 0.150;
      return mix(a, b, soft(d, w));
    #elif PATTERN == 6
      return mix(a, mix(b, c, step(0.5, fract(uv.y * 0.25 + 0.01))), soft(abs(fract(uv.y * 0.5 + 0.22 * abs(fract(uv.x * 0.5) - 0.5) * 4.0) - 0.5) - 0.22, w * 0.6));
    #elif PATTERN == 7
      float best = 9.0; vec2 id = vec2(0.0);
      for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) { vec2 g = floor(uv) + vec2(i, j); vec2 o = g + 0.25 + 0.5 * vec2(hash21(g), hash21(g + 7.7)); vec2 d2 = uv - o; float l = length(d2 * vec2(1.0, 1.25)) + 0.10 * noise2(uv * 5.0); if (l < best) { best = l; id = d2; } }
      float ring = soft(abs(best - 0.27) - 0.085, w) * step(0.18, noise2(id * 6.0 + 3.0));
      return mix(mix(a, a * 0.74, soft(best - 0.24, w)), b, ring);
    #elif PATTERN == 8
      float g = atan(cell.x, cell.y), r = length(cell);
      vec3 p = mix(a, b, soft(r - 0.20 - 0.09 * cos(5.0 * g), w));
      return mix(p, c, soft(r - 0.095, w));
    #elif PATTERN == 9
      vec2 q = step(0.5, fract(uv * 0.5)); return mix(a, b, abs(q.x - q.y));
    #elif PATTERN == 10
      float t = fract(uv.y * 0.155) * 6.0; vec3 p = vec3(1.0, 0.13, 0.17);
      p = mix(p, vec3(1.0, 0.33, 0.05), soft(1.0 - t, 0.04)); p = mix(p, vec3(1.0, 0.70, 0.06), soft(2.0 - t, 0.04)); p = mix(p, vec3(0.12, 0.60, 0.17), soft(3.0 - t, 0.04));
      p = mix(p, vec3(0.07, 0.36, 0.88), soft(4.0 - t, 0.04)); return mix(p, vec3(0.40, 0.15, 0.75), soft(5.0 - t, 0.04));
    #elif PATTERN == 11
      float cloud = noise2(uv * 0.9) * 0.6 + noise2(uv * 2.3) * 0.4;
      vec3 p = mix(a, vec3(0.42, 0.10, 0.52), smoothstep(0.42, 0.8, cloud)); p = mix(p, vec3(0.05, 0.28, 0.62), smoothstep(0.5, 0.85, noise2(uv * 1.1 + 9.0)));
      vec2 g = floor(uv * 2.6); float star = hash21(g); vec2 o = fract(uv * 2.6) - 0.3 - 0.4 * vec2(hash21(g + 3.1), hash21(g + 5.9));
      return p + vec3(1.0, 0.95, 0.85) * step(0.55, star) * soft(length(o) - 0.05 - 0.09 * fract(star * 7.0), w * 2.0);
    #else
      return a;
    #endif
  }`;

const KINDS = ['W_cloth', 'W_shine', 'W_gold', 'W_glow'];

/** Reads the packed format written by tools/models/pack.py: one geometry with a group for each kind of surface. */
async function readWear(name: string, boneIndex: (name: string) => number): Promise<Wear> {
  const response = await fetch(`models/wear/${name}.bin`);
  if (!response.ok) throw new Error(`Could not load ${name}`);
  return unpack(await response.arrayBuffer(), boneIndex);
}

export function unpack(data: ArrayBuffer, boneIndex: (name: string) => number): Wear {
  const [points, corners, groups, bones] = new Uint32Array(data, 0, 4);
  const box = new Float32Array(data, 16, 6);
  let at = 40;
  const geometry = new BufferGeometry();
  const kinds: string[] = [];
  for (let g = 0; g < groups; g++, at += 12) {
    const [kind, start, count] = new Uint32Array(data, at, 3);
    geometry.addGroup(start, count, g);
    kinds.push(KINDS[kind]);
  }
  const names = Array.from({ length: bones }, (_, i) => new TextDecoder().decode(new Uint8Array(data, at + i * 12, 12)).replace(/\0+$/, ''));
  at += bones * 12;
  const packed = new Uint16Array(data, at, points * 3);
  const position = new Float32Array(points * 3);
  for (let i = 0; i < position.length; i++) position[i] = box[i % 3] + (packed[i] / 65535) * box[3 + (i % 3)];
  at = (at + points * 6 + 3) & ~3;
  const small = new Int8Array(data, at, points * 3);
  const normal = Float32Array.from(small, (n) => n / 127);
  at = (at + points * 3 + 3) & ~3;
  const color = new Uint8Array(data, at, points * 4);
  at += points * 4;
  const index = names.map(boneIndex);
  const joints = Uint16Array.from(new Uint8Array(data, at, points * 4), (j) => index[j] ?? 0);
  at += points * 4;
  geometry.setAttribute('position', new BufferAttribute(position, 3));
  geometry.setAttribute('normal', new BufferAttribute(normal, 3));
  geometry.setAttribute('paint', new BufferAttribute(color, 4, true));
  geometry.setAttribute('skinIndex', new BufferAttribute(joints, 4));
  geometry.setAttribute('skinWeight', new BufferAttribute(new Uint8Array(data, at, points * 4), 4, true));
  geometry.setIndex(new BufferAttribute(new Uint16Array(data, at + points * 4, corners), 1));
  return { geometry, kinds };
}

const LOOKS: Record<string, { roughness: number; metalness: number; env: number }> = {
  W_cloth: { roughness: 0.88, metalness: 0, env: 0.5 },
  W_shine: { roughness: 0.24, metalness: 0, env: 1.5 },
  W_gold: { roughness: 0.26, metalness: 0.75, env: 3.2 },
  W_glow: { roughness: 0.4, metalness: 0, env: 0.6 },
};

/** The models carry their real colors. Half-clear paint marks the cloth that gets the pattern. */
function painted(kind: string, item: Item): MeshStandardMaterial {
  const { roughness, metalness, env } = LOOKS[kind] ?? LOOKS.W_cloth;
  const look = new MeshStandardMaterial({ roughness, metalness, envMapIntensity: env, transparent: true, side: DoubleSide });
  const [b, c] = item.accents.map((hex) => ({ value: new Color(hex) }));
  const pattern = PATTERNS.indexOf(item.pattern);
  look.defines = { ...look.defines, PATTERN: pattern };
  look.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { paintB: b, paintC: c });
    shader.vertexShader = shader.vertexShader.replace('void main() {', 'attribute vec4 paint; varying vec4 vPaint; varying vec3 vRest;\nvoid main() {').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position;\nvPaint = paint;');
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', `varying vec3 vRest; varying vec4 vPaint; uniform vec3 paintB, paintC;\n${PATTERN_CODE}\nvoid main() {`)
      .replace('#include <color_fragment>', `
        vec3 real = pow(vPaint.rgb, vec3(2.2));
        vec2 flatUv = ${FLAT[item.slot]} / ${PATTERN_SIZE[item.slot].toFixed(3)};
        diffuseColor.rgb = vPaint.a < 0.75 ? patterned(flatUv, real, paintB, paintC) : real;
        ${kind === 'W_cloth' ? `// A fine weave, so cloth never looks like plastic.
        vec3 thread = sin(vRest * 640.0); float weave = thread.x * thread.y + thread.y * thread.z;
        diffuseColor.rgb *= 0.94 + 0.055 * weave * (1.0 - smoothstep(0.002, 0.006, fwidth(vRest.x) + fwidth(vRest.y)));` : ''}`)
      .replace('#include <opaque_fragment>', `float rim = pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), ${kind === 'W_cloth' ? '2.0' : '3.5'});
        outgoingLight += diffuseColor.rgb * (0.16 + ${kind === 'W_cloth' ? '0.55' : '0.30'} * rim)${kind === 'W_glow' ? ' + diffuseColor.rgb * 1.1' : ''};
        #include <opaque_fragment>`);
  };
  look.customProgramCacheKey = () => `wear${kind}${item.slot}${pattern}`;
  return look;
}

interface Wear {
  geometry: BufferGeometry;
  kinds: string[];
}

/** A copy of the collar, fitted over this outfit. */
function laid({ geometry, kinds }: Wear, outfit: Wear): Wear {
  const copy = geometry.clone();
  copy.setAttribute('position', new BufferAttribute(layOver(geometry.attributes.position.array as Float32Array, outfit.geometry.attributes.position.array), 3));
  return { geometry: copy, kinds };
}

const isSkinned = (o: Object3D): o is SkinnedMesh => o instanceof SkinnedMesh;

/** Puts clothes on Marley. Models are fetched the first time they are worn. */
export class Dresser {
  readonly fur: Fur;
  private marley: Actor;
  private shapes = new Map<string, Promise<Wear>>();
  private on = new Map<Slot, { id: string; over: string | undefined; mesh: SkinnedMesh }>();
  private wish = 0;
  private body: SkinnedMesh;
  /** The part of him that clothes lie on. */
  private skin: BufferGeometry;

  constructor(marley: Actor) {
    this.marley = marley;
    this.body = marley.meshes.find(isSkinned)!;
    this.skin = marley.meshes.find((m) => (m.material as MeshStandardMaterial).name === 'M_fur')!.geometry;
    const bones = this.body.skeleton.bones.map((b) => b.name);
    for (const { geometry, material } of marley.meshes) if (/^M_(fur|face)$/.test((material as MeshStandardMaterial).name)) rehang(geometry, bones);
    this.fur = new Fur(marley.meshes.filter(isSkinned), marley.tufts!);
  }

  /** Changes into these clothes. A newer wish always wins over a slow download. */
  async wear(worn: Worn): Promise<void> {
    const wish = ++this.wish;
    const items = SLOTS.map((slot) => (worn[slot] ? BY_ID.get(worn[slot]!) : undefined)).filter((i): i is Item => i !== undefined);
    const parts = await Promise.all(items.map((item) => this.shape(item.id).catch(() => null)));
    if (wish !== this.wish) return;
    let changed = false;
    const outfitAt = items.findIndex((i) => i.slot === 'outfit');
    const outfit = parts[outfitAt] ?? null;
    for (const slot of SLOTS) {
      const now = this.on.get(slot);
      const at = items.findIndex((i) => i.slot === slot);
      const item = items[at];
      const model = item ? parts[at] : null;
      // A collar lies on top of the outfit, so it is fitted again when the outfit changes.
      const over = slot === 'collar' && outfit ? items[outfitAt].id : undefined;
      if (now?.id === item?.id && now?.over === over && (model || !item)) continue;
      changed = true;
      if (now) {
        now.mesh.removeFromParent();
        if (now.over) now.mesh.geometry.dispose();
        for (const look of now.mesh.material as MeshStandardMaterial[]) look.dispose();
      }
      this.on.delete(slot);
      if (item && model) this.on.set(slot, { id: item.id, over, mesh: this.fit(over ? laid(model, outfit!) : model, item) });
    }
    if (changed) this.fur.cover([...this.on].map(([slot, { mesh }]) => ({ points: mesh.geometry.attributes.position.array, tight: slot === 'outfit' || slot === 'shoes' })));
  }

  private shape(name: string): Promise<Wear> {
    let model = this.shapes.get(name);
    if (!model) {
      model = readWear(name, (bone) => this.body.skeleton.bones.findIndex((b) => b.name === bone));
      // Clothes hang on the same bones as the fur below them. Hats sit on the skull and shoes on the paws.
      const { slot } = BY_ID.get(name)!;
      if (slot === 'collar' || slot === 'outfit') model = model.then((wear) => (rehang(wear.geometry, this.body.skeleton.bones.map((b) => b.name), { charms: slot === 'collar', over: this.skin }), wear));
      model.catch(() => this.shapes.delete(name)); // Try again next time.
      this.shapes.set(name, model);
      // A few recent ones stay in memory; the rest are read again when they are worn.
      if (this.shapes.size > 24) {
        const worn = new Set([...this.on.values()].map((o) => o.id));
        const old = [...this.shapes.keys()].find((k) => k !== name && !worn.has(k));
        if (old) {
          void this.shapes.get(old)!.then(({ geometry }) => geometry.dispose(), () => {});
          this.shapes.delete(old);
        }
      }
    }
    return model;
  }

  private fit({ geometry, kinds }: Wear, item: Item): SkinnedMesh {
    const mesh = new SkinnedMesh(geometry, kinds.map((kind) => painted(kind, item)));
    mesh.bind(this.body.skeleton, this.body.bindMatrix);
    mesh.frustumCulled = false;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.renderOrder = 8.005;
    (this.marley.meshes[0] as Mesh).parent!.add(mesh);
    return mesh;
  }
}
