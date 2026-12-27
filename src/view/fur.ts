import { BufferAttribute, DoubleSide, MeshStandardMaterial, NoBlending, SkinnedMesh } from 'three';
import type { Texture } from 'three';
import { likeTufts } from './cat.ts';
import { lengths, plant } from './coat.ts';
import { grain } from './grain.ts';

/** The undercoat is drawn as thin layers around the body. Each layer keeps only the tips of the hairs that reach it. Tufts of longer hair grow out of it. */
const LAYERS = 8;
const GRID = 0.055;

export interface Garment {
  /** Points of the cloth, in the pose the body was modeled in. */
  points: ArrayLike<number>;
  /** Outfits and shoes hold the body in as well, so nothing shows through the cloth. */
  tight: boolean;
}

export class Fur {
  readonly shells: SkinnedMesh[] = [];
  readonly tufts: SkinnedMesh[] = [];
  private skins: SkinnedMesh[];

  constructor(meshes: SkinnedMesh[], picture: Texture) {
    this.skins = meshes.filter((m) => ['M_fur', 'M_face'].includes((m.material as MeshStandardMaterial).name));
    const noise = grain();
    for (const skin of this.skins) {
      const { geometry } = skin;
      const face = (skin.material as MeshStandardMaterial).name === 'M_face';
      const fluff = lengths(skin, face);
      geometry.setAttribute('fluff', new BufferAttribute(fluff, 1));
      geometry.setAttribute('cover', new BufferAttribute(new Float32Array(geometry.attributes.position.count * 2), 2));
      const base = skin.material as MeshStandardMaterial;
      for (let i = 1; i <= LAYERS; i++) {
        const look = new MeshStandardMaterial({ map: base.map, vertexColors: true, roughness: face ? 0.95 : 0.72, metalness: 0, envMapIntensity: face ? 0.25 : 0.6, transparent: true });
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
              transformed += objectNormal * (vFluff * height - 0.034 * cover.y);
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
              outgoingLight += diffuseColor.rgb * 0.55 + vec3(0.115, 0.135, ${face ? '0.150' : '0.215'}) * ${face ? '0.45 * ' : ''}rim * height * height * (0.18 + 0.37 * smoothstep(0.004, 0.045, vFluff));
              #include <opaque_fragment>`);
        };
        look.customProgramCacheKey = () => `fluff${face}`;
        const shell = new SkinnedMesh(geometry, look);
        shell.bind(skin.skeleton, skin.bindMatrix);
        shell.frustumCulled = false;
        shell.receiveShadow = true;
        shell.renderOrder = 8 + i / 100;
        skin.parent!.add(shell);
        this.shells.push(shell);
      }
      squeeze(base);
      const hair = new MeshStandardMaterial({ map: picture, color: '#232225', roughness: 0.9, metalness: 0, envMapIntensity: 0.22, side: DoubleSide, alphaTest: 0.38, alphaToCoverage: true, transparent: true, blending: NoBlending });
      hair.name = `${base.name}_tufts`;
      likeTufts(hair);
      const grown = plant(skin, fluff);
      grown.setAttribute('cover', new BufferAttribute(new Float32Array(grown.attributes.position.count * 2), 2));
      const coat = new SkinnedMesh(grown, hair);
      coat.bind(skin.skeleton, skin.bindMatrix);
      coat.frustumCulled = false;
      coat.receiveShadow = true;
      coat.renderOrder = 8.2;
      skin.parent!.add(coat);
      this.tufts.push(coat);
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
    for (const { geometry } of [...this.skins, ...this.tufts]) {
      const { cover } = geometry.attributes;
      const position = geometry.attributes.root ?? geometry.attributes.position;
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

  /** A phone that cannot keep up gets fewer layers and half of the tufts. */
  thin(): void {
    for (const { geometry } of this.tufts) geometry.setDrawRange(0, Math.floor(geometry.index!.count / 24) * 12);
    this.shells.forEach((shell, i) => (shell.visible = i % 2 === 1));
  }
}

/** Lets the bare skin follow the same rule as the fur: under tight clothes it moves in a little. */
function squeeze(look: MeshStandardMaterial): void {
  const before = look.onBeforeCompile;
  const name = look.customProgramCacheKey();
  look.onBeforeCompile = (shader, renderer) => {
    before.call(look, shader, renderer);
    shader.vertexShader = shader.vertexShader.replace('void main() {', 'attribute vec2 cover;\nvoid main() {').replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed -= objectNormal * 0.034 * cover.y;');
  };
  look.customProgramCacheKey = () => `${name}squeeze`;
}
