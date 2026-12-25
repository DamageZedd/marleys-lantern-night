import {
  AdditiveBlending,
  CanvasTexture,
  Color,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  Quaternion,
  Scene,
  ShaderMaterial,
  Vector3,
} from 'three';
import { LAMP, PICTURE } from '../game/town.ts';
import type { Town } from '../game/types.ts';
import { layer } from './layers.ts';
import type { Art, Placement } from './layers.ts';
import { at } from './stage.ts';
import { beadTexture, glowTexture, HEX, symbolTexture } from './symbols.ts';

export const VILLAGE: Placement = { x: 80, y: 1665, scale: 0.838, z: 3, relief: 5, order: 20 };

const MAP_SCALE = 0.2;
const POOL = 150;

/** The village at night. Each lit spot brings back the warm painting around it. */
export class TownView {
  private town: Town;
  private art: Art;
  private level: Float32Array;
  private wanted: Float32Array;
  private flash: Float32Array;
  private colors = HEX.map((h) => new Color(h));
  private beads: InstancedMesh;
  private glow: InstancedMesh;
  private symbols: { mesh: InstancedMesh; spots: number[] }[] = [];
  private lightCanvas = document.createElement('canvas');
  private lightMap: CanvasTexture;
  private pools: HTMLCanvasElement[] = [];
  private material: ShaderMaterial;
  private darkenFor = 0;
  private strong = false;
  private matrix = new Matrix4();
  private position = new Vector3();
  private scale = new Vector3();
  private turn = new Quaternion();
  private color = new Color();

  constructor(scene: Scene, town: Town, art: Art) {
    this.town = town;
    this.art = art;
    const count = town.spots.length;
    this.level = new Float32Array(count);
    this.wanted = new Float32Array(count);
    this.flash = new Float32Array(count);

    this.lightCanvas.width = Math.round(PICTURE.width * MAP_SCALE);
    this.lightCanvas.height = Math.round(PICTURE.height * MAP_SCALE);
    this.lightMap = new CanvasTexture(this.lightCanvas);
    this.pools = HEX.map(lightPool);

    this.material = new ShaderMaterial({
      uniforms: { map: { value: art.texture }, light: { value: this.lightMap }, share: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `
        uniform sampler2D map; uniform sampler2D light; uniform float share; varying vec2 vUv;
        void main() {
          vec4 paint = texture2D(map, vUv);
          vec3 glow = texture2D(light, vUv).rgb;
          float lit = clamp(max(glow.r, max(glow.g, glow.b)) * 2.1, 0.0, 1.0);
          // Painted window light: bright and yellow. It stays off until a firefly comes.
          float pane = smoothstep(0.28, 0.5, paint.r - paint.b) * smoothstep(0.55, 0.8, paint.g);
          vec3 night = paint.rgb * mix(vec3(0.15, 0.17, 0.34), vec3(0.34, 0.31, 0.42), share);
          night = mix(night, vec3(0.05, 0.05, 0.11), pane * 0.85);
          vec3 warm = paint.rgb * (vec3(1.0, 0.93, 0.78) + glow * 0.16) + vec3(1.0, 0.72, 0.3) * pane * 0.45;
          gl_FragColor = vec4(mix(night, warm, lit), paint.a);
          #include <colorspace_fragment>
        }`,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    scene.add(layer(art, VILLAGE, this.material, 90) as Mesh);

    const plane = new PlaneGeometry(1, 1);
    const look = { transparent: true, depthTest: false, depthWrite: false };
    this.beads = new InstancedMesh(plane, new MeshBasicMaterial({ map: beadTexture(), ...look }), count);
    this.glow = new InstancedMesh(plane, new MeshBasicMaterial({ map: glowTexture(), blending: AdditiveBlending, ...look }), count);
    this.beads.renderOrder = 21;
    this.glow.renderOrder = 22;
    scene.add(this.beads, this.glow);
    for (let color = 0; color < 5; color++) {
      const spots = town.spots.filter((s) => s.color === color).map((s) => s.id);
      const mesh = new InstancedMesh(plane, new MeshBasicMaterial({ map: symbolTexture(color), ...look }), spots.length);
      mesh.renderOrder = 23;
      this.symbols.push({ mesh, spots });
      scene.add(mesh);
    }
    for (const mesh of [this.beads, this.glow, ...this.symbols.map((s) => s.mesh)]) mesh.frustumCulled = false;
    this.arrange();
    this.paintAll();
  }

  /** Where a light is in 3D. */
  spotPosition(id: number, target: Vector3): Vector3 {
    const s = this.town.spots[id];
    const depth = this.art.depth(s.x / PICTURE.width, s.y / PICTURE.height);
    return at(VILLAGE.x + s.x * VILLAGE.scale, VILLAGE.y + s.y * VILLAGE.scale, VILLAGE.z + (depth - 0.5) * VILLAGE.relief, target);
  }

  setLit(spot: number, lit: boolean): void {
    this.wanted[spot] = lit ? 1 : 0;
    if (lit) this.flash[spot] = 1;
  }

  /** Puts every light out over the given time, farthest from the lamp first. */
  goDark(ms: number): void {
    this.darkenFor = ms;
  }

  setStrongSymbols(on: boolean): void {
    this.strong = on;
    this.arrange();
  }

  /** How much of the village is lit, from 0 to 1. */
  get share(): number {
    return this.level.reduce((sum, l) => sum + l, 0) / this.level.length;
  }

  reset(): void {
    this.wanted.fill(0);
    this.level.fill(0);
    this.flash.fill(0);
    this.darkenFor = 0;
    this.paintAll();
  }

  update(dtMs: number): void {
    const dt = Math.min(dtMs, 50);
    if (this.darkenFor > 0) {
      this.darkenFor -= dt;
      const farthest = Math.max(...this.town.distance);
      const keep = (this.darkenFor / 1200) * farthest;
      this.town.distance.forEach((d, i) => {
        if (d > keep) this.wanted[i] = 0;
      });
    }
    let changed = false;
    for (let i = 0; i < this.level.length; i++) {
      const gap = this.wanted[i] - this.level[i];
      if (gap === 0 && this.flash[i] === 0) continue;
      this.level[i] = Math.abs(gap) < 0.01 ? this.wanted[i] : this.level[i] + gap * Math.min(1, dt / 110);
      this.flash[i] = this.flash[i] < 0.02 ? 0 : this.flash[i] * Math.exp(-dt / 200);
      this.paint(i);
      changed = true;
    }
    if (changed) this.refresh();
  }

  private arrange(): void {
    const put = (mesh: InstancedMesh, index: number, spot: number, size: number): void => {
      this.spotPosition(spot, this.position);
      this.matrix.compose(this.position, this.turn, this.scale.setScalar(size));
      mesh.setMatrixAt(index, this.matrix);
      mesh.instanceMatrix.needsUpdate = true;
    };
    this.town.spots.forEach((_, i) => {
      put(this.beads, i, i, this.strong ? 0.36 : 0.25);
      put(this.glow, i, i, 0.95);
    });
    for (const { mesh, spots } of this.symbols) {
      spots.forEach((id, i) => put(mesh, i, id, this.strong ? 0.27 : 0.14));
      (mesh.material as MeshBasicMaterial).opacity = this.strong ? 1 : 0.7;
    }
  }

  private paint(i: number): void {
    const base = this.colors[this.town.spots[i].color];
    const level = this.level[i];
    this.color.copy(base).multiplyScalar(0.34 + level * 0.8);
    if (this.flash[i] > 0) this.color.lerp(this.colors[5], this.flash[i] * 0.7);
    this.beads.setColorAt(i, this.color);
    this.color.copy(base).multiplyScalar(0.02 + level * 0.3 + this.flash[i] * 0.9);
    this.glow.setColorAt(i, this.color);
  }

  private paintAll(): void {
    this.town.spots.forEach((_, i) => this.paint(i));
    this.refresh();
  }

  private refresh(): void {
    this.beads.instanceColor!.needsUpdate = true;
    this.glow.instanceColor!.needsUpdate = true;
    this.material.uniforms.share.value = this.share;
    const g = this.lightCanvas.getContext('2d')!;
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    g.fillStyle = '#000';
    g.fillRect(0, 0, this.lightCanvas.width, this.lightCanvas.height);
    g.globalCompositeOperation = 'lighter';
    const size = POOL * 2 * MAP_SCALE;
    const pour = (pool: HTMLCanvasElement, x: number, y: number, strength: number): void => {
      g.globalAlpha = Math.min(1, strength);
      g.drawImage(pool, x * MAP_SCALE - size / 2, y * MAP_SCALE - size / 2, size, size);
    };
    pour(this.pools[5], LAMP.x, LAMP.y, 0.8);
    this.town.spots.forEach((s, i) => {
      if (this.level[i] > 0.01) pour(this.pools[s.color], s.x, s.y, this.level[i] * 0.3 + this.flash[i] * 0.25);
    });
    this.lightMap.needsUpdate = true;
  }
}

/** A soft round pool of light, mostly warm with a hint of its color. */
function lightPool(hex: string): HTMLCanvasElement {
  const pool = document.createElement('canvas');
  pool.width = pool.height = 64;
  const g = pool.getContext('2d')!;
  const c = new Color(hex).lerp(new Color('#ffd9a0'), 0.62);
  const rgb = [c.r, c.g, c.b].map((v) => Math.round(255 * v ** 0.4545)).join(',');
  const fade = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  fade.addColorStop(0, `rgba(${rgb},1)`);
  fade.addColorStop(0.4, `rgba(${rgb},0.5)`);
  fade.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = fade;
  g.fillRect(0, 0, 64, 64);
  return pool;
}
