import { BufferAttribute, Data3DTexture, LinearFilter, MeshStandardMaterial, RedFormat, RepeatWrapping, SkinnedMesh, Vector3 } from 'three';

/** Fur is drawn as thin layers around the body. Each layer keeps only the tips of the hairs that reach it. */
const LAYERS = 16;
const GRID = 0.055;

/** Fine random grain. Every grain that is bright enough becomes one hair. */
function grain(): Data3DTexture {
  const n = 64;
  let seed = 7;
  const random = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
  let field = Float32Array.from({ length: n ** 3 }, random);
  // One soft pass makes each hair about two grains wide.
  const at = (f: Float32Array, x: number, y: number, z: number): number => f[((z + n) % n) * n * n + ((y + n) % n) * n + ((x + n) % n)];
  for (const [dx, dy, dz] of [[1, 0, 0], [0, 1, 0], [0, 0, 1]]) {
    const next = new Float32Array(field.length);
    for (let z = 0, i = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++, i++) next[i] = at(field, x, y, z) * 0.5 + (at(field, x + dx, y + dy, z + dz) + at(field, x - dx, y - dy, z - dz)) * 0.25;
    field = next;
  }
  // Spread the values evenly, so a threshold of 0.7 keeps exactly 30% of the hairs.
  const order = Array.from(field.keys()).sort((a, b) => field[a] - field[b]);
  const data = new Uint8Array(field.length);
  order.forEach((i, rank) => (data[i] = Math.floor((rank / order.length) * 256)));
  const texture = new Data3DTexture(data, n, n, n);
  texture.format = RedFormat;
  texture.minFilter = texture.magFilter = LinearFilter;
  texture.wrapS = texture.wrapT = texture.wrapR = RepeatWrapping;
  texture.unpackAlignment = 1;
  texture.needsUpdate = true;
  return texture;
}

/** How long the fur is at every point, in the model's own units. */
function lengths(mesh: SkinnedMesh, bald: Vector3[]): Float32Array {
  const { position, skinIndex, skinWeight, color } = mesh.geometry.attributes;
  const names = mesh.skeleton.bones.map((b) => b.name.replace(/[LR]$/, ''));
  const by: Record<string, number> = { hips: 0.046, spine: 0.044, chest: 0.062, neck: 0.066, head: 0.030, ear: 0.0065, arm: 0.036, fore: 0.022, paw: 0.012, thigh: 0.046, shin: 0.028, foot: 0.016, toe: 0.012, tail0: 0.055, tail1: 0.06, tail2: 0.062, tail3: 0.062, tail4: 0.06, tail5: 0.055 };
  const out = new Float32Array(position.count);
  const p = new Vector3();
  const face = (mesh.material as MeshStandardMaterial).name === 'M_face';
  for (let i = 0; i < out.length; i++) {
    p.fromBufferAttribute(position, i);
    let length = 0;
    for (let k = 0; k < 4; k++) length += skinWeight.getComponent(i, k) * (by[names[skinIndex.getComponent(i, k)]] ?? 0.03);
    // Fluffy cheeks and a proud chest; short, neat fur on the face.
    const muzzle = Math.max(0, Math.min(1, (p.z - 0.70) / 0.14));
    length *= 1 - 0.72 * muzzle * (p.y > 0.95 ? 1 : 0);
    if (Math.abs(p.x) > 0.2 && p.y > 1 && p.y < 1.3 && p.z > 0.4) length *= 1.35;
    if (face) length *= 1 - 0.45 * color.getX(i);
    // Tufts: neighboring hairs clump a little.
    length *= 0.86 + 0.28 * Math.sin(p.x * 31 + Math.sin(p.y * 23) * 2) * Math.sin(p.y * 27 + p.z * 19);
    for (const spot of bald) length *= Math.max(0, Math.min(1, (p.distanceTo(spot) - 0.028) / 0.05));
    out[i] = length;
  }
  return out;
}

/** Eyelids and nose stay smooth. */
function baldSpots(meshes: SkinnedMesh[]): Vector3[] {
  const spots: Vector3[] = [];
  let nose: Vector3 | null = null;
  for (const mesh of meshes) {
    const { position } = mesh.geometry.attributes;
    const lids = mesh.geometry.morphAttributes.position?.[0];
    for (let i = 0; i < position.count; i++) {
      const p = new Vector3().fromBufferAttribute(position, i);
      if (lids && Math.hypot(lids.getX(i), lids.getY(i), lids.getZ(i)) > 0.004 && !spots.some((s) => s.distanceTo(p) < 0.02)) spots.push(p);
      if (Math.abs(p.x) < 0.03 && p.y > 0.95 && p.z > (nose?.z ?? 0)) nose = p;
    }
  }
  return nose ? [...spots, nose] : spots;
}

export interface Garment {
  /** Points of the cloth, in the pose the body was modeled in. */
  points: ArrayLike<number>;
  /** Outfits and shoes hold the body in as well, so nothing shows through the cloth. */
  tight: boolean;
}

export class Fur {
  readonly shells: SkinnedMesh[] = [];
  private skins: SkinnedMesh[];

  constructor(meshes: SkinnedMesh[]) {
    this.skins = meshes.filter((m) => ['M_fur', 'M_face'].includes((m.material as MeshStandardMaterial).name));
    const bald = baldSpots(this.skins);
    const noise = grain();
    for (const skin of this.skins) {
      const { geometry } = skin;
      geometry.setAttribute('fluff', new BufferAttribute(lengths(skin, bald), 1));
      geometry.setAttribute('cover', new BufferAttribute(new Float32Array(geometry.attributes.position.count * 2), 2));
      const base = skin.material as MeshStandardMaterial;
      const face = base.name === 'M_face';
      for (let i = 1; i <= LAYERS; i++) {
        const look = new MeshStandardMaterial({ map: base.map, vertexColors: true, roughness: 0.72, metalness: 0, envMapIntensity: 0.6, transparent: true });
        look.name = `${base.name}_fluff`;
        const height = { value: i / LAYERS };
        look.onBeforeCompile = (shader) => {
          shader.uniforms.grain = { value: noise };
          shader.uniforms.height = height;
          shader.vertexShader = shader.vertexShader
            .replace('void main() {', 'attribute float fluff; attribute vec2 cover; uniform float height; varying vec3 vRest; varying float vFluff;\nvoid main() {')
            .replace('#include <begin_vertex>', `#include <begin_vertex>
              vRest = position;
              vFluff = fluff * (1.0 - cover.x);
              transformed += objectNormal * (vFluff * height - 0.022 * cover.y);
              // Hair grows out, then falls down and back.
              transformed += vec3(0.0, -0.75, -0.55) * vFluff * height * height * 0.62;`);
          shader.fragmentShader = shader.fragmentShader
            .replace('void main() {', 'uniform highp sampler3D grain; uniform float height; varying vec3 vRest; varying float vFluff;\nvoid main() {')
            .replace('#include <color_fragment>', `${face ? 'diffuseColor.rgb = mix(vec3(0.0150, 0.0143, 0.0136), diffuseColor.rgb, vColor.r);' : '#include <color_fragment>'}
              // Stretched along the body, so every hair reads as a fine streak that runs down and back.
              float hair = texture(grain, vec3(vRest.x * 10.5, vRest.y * 3.1 + vRest.z * 1.2, vRest.z * 5.2 - vRest.y * 1.4)).r;
              float tuft = texture(grain, vRest * 0.62).r;
              if (vFluff < 0.0025 || hair < mix(0.34, 0.985, pow(height, 0.72)) - 0.10 * tuft) discard;
              // Dark near the skin, lighter at the tips, where the light gets in.
              float deep = smoothstep(0.004, 0.045, vFluff);
              diffuseColor.rgb = diffuseColor.rgb * mix(vec3(1.0), vec3(0.80, 0.84, 0.95) * mix(0.42, 1.55, height), deep) + vec3(0.0090, 0.0082, 0.0096) * height * deep * (0.4 + hair);`)
            .replace('#include <opaque_fragment>', `float rim = pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 2.2);
              outgoingLight += diffuseColor.rgb * 0.55 + vec3(0.115, 0.135, 0.215) * rim * height * height * (0.18 + 0.37 * smoothstep(0.004, 0.045, vFluff));
              #include <opaque_fragment>`);
        };
        look.customProgramCacheKey = () => `fluff${face}`;
        const shell = new SkinnedMesh(geometry, look);
        shell.bind(skin.skeleton, skin.bindMatrix);
        shell.morphTargetDictionary = skin.morphTargetDictionary;
        shell.morphTargetInfluences = skin.morphTargetInfluences; // The lids move together with the skin.
        shell.frustumCulled = false;
        shell.receiveShadow = true;
        shell.renderOrder = 8 + i / 100;
        skin.parent!.add(shell);
        this.shells.push(shell);
      }
      squeeze(base);
    }
  }

  /** Presses the fur flat under clothes. */
  cover(garments: Garment[]): void {
    const cells = new Map<number, [number, number, number, boolean][]>();
    const key = (x: number, y: number, z: number): number => (Math.floor(x / GRID) + 64) * 65536 + (Math.floor(y / GRID) + 64) * 256 + Math.floor(z / GRID) + 64;
    for (const { points, tight } of garments) {
      for (let i = 0; i < points.length; i += 3) {
        const k = key(points[i], points[i + 1], points[i + 2]);
        if (!cells.has(k)) cells.set(k, []);
        cells.get(k)!.push([points[i], points[i + 1], points[i + 2], tight]);
      }
    }
    for (const { geometry } of this.skins) {
      const { position, cover } = geometry.attributes;
      for (let i = 0; i < position.count; i++) {
        const x = position.getX(i);
        const y = position.getY(i);
        const z = position.getZ(i);
        let near = Infinity;
        let snug = Infinity;
        for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
          for (const [px, py, pz, tight] of cells.get(key(x + a * GRID, y + b * GRID, z + c * GRID)) ?? []) {
            const far = Math.hypot(px - x, py - y, pz - z);
            near = Math.min(near, far);
            if (tight) snug = Math.min(snug, far);
          }
        }
        const under = (far: number, reach: number): number => Math.max(0, Math.min(1, (reach - far) / 0.016));
        const held = under(snug, 0.055);
        cover.setXY(i, Math.max(held, under(near, 0.034)), held);
      }
      cover.needsUpdate = true;
    }
  }

  /** A phone that cannot keep up gets fewer, thicker layers. */
  thin(): void {
    this.shells.forEach((shell, i) => (shell.visible = i % 2 === 1));
  }
}

/** Lets the bare skin follow the same rule as the fur: under tight clothes it moves in a little. */
function squeeze(look: MeshStandardMaterial): void {
  const before = look.onBeforeCompile;
  const name = look.customProgramCacheKey();
  look.onBeforeCompile = (shader, renderer) => {
    before.call(look, shader, renderer);
    shader.vertexShader = shader.vertexShader.replace('void main() {', 'attribute vec2 cover;\nvoid main() {').replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed -= objectNormal * 0.022 * cover.y;');
  };
  look.customProgramCacheKey = () => `${name}squeeze`;
}
