import {
  AdditiveBlending,
  BoxGeometry,
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DynamicDrawUsage,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Group as Node3D,
  InstancedMesh,
  LineBasicMaterial,
  LineSegments,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  OctahedronGeometry,
  PlaneGeometry,
  Quaternion,
  Scene,
  Shape,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { CONSTELLATION, HOUSES, LAMP } from '../game/town.ts';
import { TAIL_SLOT } from '../game/types.ts';
import type { Group, SpotKind, Town } from '../game/types.ts';
import type { Flight } from './playback.ts';
import { countTexture, glowTexture, HEX, symbolTexture } from './symbols.ts';

const MAX_FLIES = 700;
const FLIES_PER_GROUP = 12;
const UNLIT = 0.17;
const BRANCH_X = [-3.7, -1.85, 0, 1.85, 3.7];
const BRANCH_Y = -0.55;
const BRANCH_Z = 4.2;
const CAT_FUR = ['#f0a04b', '#f4efe6', '#8d8f9e', '#d98b5f', '#fff3d6', '#6f6a7d'];
const WALLS = ['#5a4f86', '#4a5a8f', '#6a4d7d', '#3d4680', '#51437a', '#42507f'];
const ROOFS = ['#2f2757', '#28345f', '#3a2650', '#232a56', '#2f2551', '#263058'];

interface HouseModel {
  walls: MeshLambertMaterial;
  cat: Node3D;
  smoke: Sprite[];
  roofY: number;
  awake: number;
  target: number;
}

interface Spark {
  position: Vector3;
  velocity: Vector3;
  color: Color;
  age: number;
  life: number;
}

/** Houses, lights, stars, and fireflies. It only shows what it is told. */
export class TownView {
  /** Where fireflies wait on Marley's tail. */
  readonly tail = new Vector3(-3.6, -1.6, 2.8);
  mouth: (column: number, target: Vector3) => Vector3 = (_c, t) => t;
  reducedMotion = false;
  private town: Town;
  private root = new Node3D();
  private colors = HEX.map((h) => new Color(h));
  private lights = new Map<SpotKind, InstancedMesh>();
  private index: number[] = [];
  private glow: InstancedMesh;
  private symbols: { mesh: InstancedMesh; spots: number[] }[] = [];
  private level: Float32Array;
  private wanted: Float32Array;
  private flash: Float32Array;
  private flies: InstancedMesh;
  private flights: Flight[] = [];
  private waiting: Group[] = [];
  private tags: { sprite: Sprite; key: string }[] = [];
  private houses: HouseModel[] = [];
  private lines: LineSegments<BufferGeometry, LineBasicMaterial>;
  private linesWanted = 0;
  private sparks: Spark[] = [];
  private fireworksLeft = 0;
  private nextFirework = 0;
  private time = 0;
  private matrix = new Matrix4();
  private position = new Vector3();
  private from = new Vector3();
  private to = new Vector3();
  private scale = new Vector3();
  private turn = new Quaternion();
  private color = new Color();

  constructor(scene: Scene, town: Town) {
    this.town = town;
    scene.add(this.root);
    const count = town.spots.length;
    this.level = new Float32Array(count);
    this.wanted = new Float32Array(count);
    this.flash = new Float32Array(count);

    this.buildGround();
    this.buildHouses();
    this.buildTreesAndLamp();
    this.buildLights();

    const glowLook = () =>
      new MeshBasicMaterial({ map: glowTexture(), blending: AdditiveBlending, transparent: true, depthWrite: false });
    this.glow = new InstancedMesh(new PlaneGeometry(1, 1), glowLook(), count);
    town.spots.forEach((s, i) => {
      const size = s.kind === 'window' ? 0.95 : 1.05;
      this.place(s.x, s.y, s.z + 0.12, size);
      this.glow.setMatrixAt(i, this.matrix);
      this.glow.setColorAt(i, this.color.set(0, 0, 0));
    });
    this.glow.frustumCulled = false;
    this.root.add(this.glow);

    this.flies = new InstancedMesh(new PlaneGeometry(1, 1), glowLook(), MAX_FLIES);
    this.flies.instanceMatrix.setUsage(DynamicDrawUsage);
    this.flies.setColorAt(0, this.color.set(0, 0, 0));
    this.flies.instanceColor!.setUsage(DynamicDrawUsage);
    this.flies.frustumCulled = false;
    this.flies.renderOrder = 4;
    this.root.add(this.flies);

    const points = CONSTELLATION.flatMap((pair) =>
      pair.flatMap((id) => [town.spots[id].x, town.spots[id].y, town.spots[id].z]),
    );
    const shape = new BufferGeometry();
    shape.setAttribute('position', new Float32BufferAttribute(points, 3));
    this.lines = new LineSegments(shape, new LineBasicMaterial({ color: '#dfe6ff', transparent: true, opacity: 0 }));
    this.root.add(this.lines);

    for (let i = 0; i <= TAIL_SLOT; i++) {
      const sprite = new Sprite(new SpriteMaterial({ depthTest: false }));
      sprite.scale.set(0.95, 0.475, 1);
      sprite.renderOrder = 6;
      sprite.visible = false;
      this.root.add(sprite);
      this.tags.push({ sprite, key: '' });
    }
    this.paintAll();
  }

  setLit(spot: number, lit: boolean): void {
    this.wanted[spot] = lit ? 1 : 0;
    if (lit) this.flash[spot] = 1;
  }

  showWaiting(waiting: Group[]): void {
    this.waiting = waiting;
    this.tags.forEach((tag, slot) => {
      const group = waiting.find((g) => g.slot === slot);
      tag.sprite.visible = group !== undefined;
      const key = group ? `${group.color}:${group.count}` : '';
      if (group && key !== tag.key) {
        tag.sprite.material.map?.dispose();
        tag.sprite.material.map = countTexture(group.color, group.count);
        tag.sprite.material.needsUpdate = true;
      }
      tag.key = key;
    });
  }

  drawFlights(flights: Flight[]): void {
    this.flights = flights;
  }

  wake(house: number): void {
    this.houses[house].target = 1;
  }

  showConstellation(on: boolean): void {
    this.linesWanted = on ? 1 : 0;
  }

  celebrate(): void {
    this.fireworksLeft = this.reducedMotion ? 0 : 9;
    this.nextFirework = 0;
  }

  /** Puts out one house, or everything outside the houses when `house` is null. */
  darken(house: number | null): void {
    this.town.spots.forEach((s, i) => {
      if (s.house === house) this.wanted[i] = 0;
    });
    if (house !== null) this.houses[house].target = 0;
  }

  setStrongSymbols(on: boolean): void {
    for (const { mesh, spots } of this.symbols) {
      (mesh.material as MeshBasicMaterial).opacity = on ? 1 : 0.5;
      spots.forEach((id, i) => {
        const s = this.town.spots[id];
        this.place(s.x, s.y, s.z + 0.16, on ? 0.27 : 0.17);
        mesh.setMatrixAt(i, this.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  reset(): void {
    this.wanted.fill(0);
    this.level.fill(0);
    this.flash.fill(0);
    this.houses.forEach((h) => (h.target = 0));
    this.linesWanted = 0;
    this.fireworksLeft = 0;
    this.sparks = [];
    this.flights = [];
    this.showWaiting([]);
    this.paintAll();
  }

  update(dtMs: number): void {
    const dt = Math.min(dtMs, 50);
    this.time += dt;
    this.updateLights(dt);
    this.updateHouses(dt);
    this.updateSparks(dt);
    this.updateFlies();
    const { material } = this.lines;
    material.opacity += (this.linesWanted * 0.85 - material.opacity) * Math.min(1, dt / 500);
    this.lines.visible = material.opacity > 0.01;
  }

  private place(x: number, y: number, z: number, size: number): void {
    this.matrix.compose(this.position.set(x, y, z), this.turn, this.scale.setScalar(size));
  }

  private paint(i: number): void {
    const spot = this.town.spots[i];
    const mesh = this.lights.get(spot.kind)!;
    const base = this.colors[spot.color];
    const level = this.level[i];
    this.color.copy(base).multiplyScalar(UNLIT + (1 - UNLIT) * level);
    if (this.flash[i] > 0) this.color.lerp(this.colors[5], this.flash[i] * level * 0.8);
    mesh.setColorAt(this.index[i], this.color);
    this.color.copy(base).multiplyScalar(level * ((spot.kind === 'window' ? 0.13 : 0.5) + this.flash[i] * 0.6));
    this.glow.setColorAt(i, this.color);
  }

  private paintAll(): void {
    this.town.spots.forEach((_, i) => this.paint(i));
    this.colorsChanged();
  }

  private colorsChanged(): void {
    for (const mesh of this.lights.values()) mesh.instanceColor!.needsUpdate = true;
    this.glow.instanceColor!.needsUpdate = true;
  }

  private updateLights(dt: number): void {
    let changed = false;
    for (let i = 0; i < this.level.length; i++) {
      const gap = this.wanted[i] - this.level[i];
      if (Math.abs(gap) < 0.002 && this.flash[i] === 0) continue;
      this.level[i] = Math.abs(gap) < 0.01 ? this.wanted[i] : this.level[i] + gap * Math.min(1, dt / 90);
      this.flash[i] = this.flash[i] < 0.02 ? 0 : this.flash[i] * Math.exp(-dt / 190);
      this.paint(i);
      changed = true;
    }
    if (changed) this.colorsChanged();
  }

  private updateHouses(dt: number): void {
    this.houses.forEach((h, n) => {
      h.awake += (h.target - h.awake) * Math.min(1, dt / 260);
      h.walls.emissiveIntensity = h.awake * 0.3;
      h.cat.position.y = h.roofY - 0.75 + h.awake * 0.75;
      h.cat.visible = h.awake > 0.03;
      h.cat.rotation.z = Math.sin(this.time / 600 + n) * 0.12;
      h.smoke.forEach((puff, i) => {
        const t = (this.time / 3200 + i / h.smoke.length) % 1;
        puff.position.y = h.roofY + 0.35 + t * 1.3;
        puff.position.x = Math.sin(t * 5 + n) * 0.12 + 0.72;
        puff.scale.setScalar(0.25 + t * 0.6);
        puff.material.opacity = h.awake * (1 - t) * 0.35;
        puff.visible = puff.material.opacity > 0.01;
      });
    });
  }

  private updateSparks(dt: number): void {
    if (this.fireworksLeft > 0) {
      this.nextFirework -= dt;
      if (this.nextFirework <= 0) {
        this.burst(this.fireworksLeft--);
        this.nextFirework = 380;
      }
    }
    const s = dt / 1000;
    for (const spark of this.sparks) {
      spark.age += dt;
      spark.velocity.y -= 1.6 * s;
      spark.velocity.multiplyScalar(1 - 0.9 * s);
      spark.position.addScaledVector(spark.velocity, s);
    }
    this.sparks = this.sparks.filter((p) => p.age < p.life);
  }

  private burst(n: number): void {
    const x = Math.sin(n * 2.6) * 3.6;
    const y = 8.4 + ((n * 1.7) % 3);
    for (let i = 0; i < 42; i++) {
      const a = i * 2.39996;
      const up = 1 - (2 * i + 1) / 42;
      const r = Math.sqrt(1 - up * up);
      this.sparks.push({
        position: new Vector3(x, y, -2),
        velocity: new Vector3(Math.cos(a) * r, up, Math.sin(a) * r * 0.4).multiplyScalar(2.6),
        color: this.colors[n % 5],
        age: 0,
        life: 1300,
      });
    }
  }

  private slotPosition(slot: number, target: Vector3): Vector3 {
    return slot === TAIL_SLOT ? target.copy(this.tail) : target.set(BRANCH_X[slot], BRANCH_Y + 0.45, BRANCH_Z);
  }

  private updateFlies(): void {
    let n = 0;
    const draw = (x: number, y: number, z: number, size: number, color: Color, bright: number): void => {
      if (n >= MAX_FLIES) return;
      this.place(x, y, z, size);
      this.flies.setMatrixAt(n, this.matrix);
      this.flies.setColorAt(n, this.color.copy(color).multiplyScalar(bright));
      n++;
    };

    for (const group of this.waiting) {
      const at = this.slotPosition(group.slot, this.to);
      const shown = Math.min(group.count, FLIES_PER_GROUP);
      for (let i = 0; i < shown; i++) {
        const a = this.time / 640 + i * 2.4 + group.slot;
        const x = at.x + Math.cos(a) * (0.3 + (i % 3) * 0.14);
        const y = at.y + Math.sin(a * 1.31 + i) * 0.26;
        draw(x, y, at.z + 0.2, 0.42, this.colors[group.color], 1);
      }
    }

    for (const flight of this.flights) {
      const { event } = flight;
      if (event.type !== 'land' && event.type !== 'park') continue;
      const start =
        flight.from === 'jar' ? this.mouth(flight.column, this.from) : this.slotPosition(flight.from, this.from);
      let color: Color;
      let size = 0.6;
      let copies = 1;
      if ('spot' in flight.to) {
        const spot = this.town.spots[flight.to.spot];
        this.to.set(spot.x, spot.y, spot.z + 0.2);
        color = this.colors[spot.color];
      } else {
        this.slotPosition(flight.to.slot, this.to);
        color = this.colors[event.type === 'park' ? event.color : 5];
        copies = event.type === 'park' ? Math.min(event.count, FLIES_PER_GROUP) : 1;
        size = 0.42;
      }
      const seed = 'spot' in flight.to ? flight.to.spot : flight.to.slot;
      for (let c = 0; c < copies; c++) {
        const t = Math.max(0, flight.progress - c * 0.02);
        const ease = t * t * (3 - 2 * t);
        const loose = Math.sin(t * Math.PI);
        const x = start.x + (this.to.x - start.x) * ease + Math.sin(seed * 1.7 + c + t * 7) * 0.7 * loose;
        const y = start.y + (this.to.y - start.y) * ease + (0.9 + Math.cos(seed + c * 2) * 0.5) * loose;
        const z = start.z + (this.to.z - start.z) * ease + loose * 1.1;
        draw(x, y, z, size, color, 1.5);
        if (copies === 1 && t > 0.08) {
          const back = 0.06;
          const e = (t - back) * (t - back) * (3 - 2 * (t - back));
          const l = Math.sin((t - back) * Math.PI);
          draw(
            start.x + (this.to.x - start.x) * e + Math.sin(seed * 1.7 + (t - back) * 7) * 0.7 * l,
            start.y + (this.to.y - start.y) * e + (0.9 + Math.cos(seed) * 0.5) * l,
            start.z + (this.to.z - start.z) * e + l * 1.1,
            size * 0.6,
            color,
            0.6,
          );
        }
      }
    }

    for (const spark of this.sparks) {
      const left = 1 - spark.age / spark.life;
      draw(spark.position.x, spark.position.y, spark.position.z, 0.4, spark.color, left * 1.6);
    }

    this.flies.count = n;
    this.flies.instanceMatrix.needsUpdate = true;
    this.flies.instanceColor!.needsUpdate = true;

    this.tags.forEach(({ sprite }, slot) => {
      if (!sprite.visible) return;
      this.slotPosition(slot, this.to);
      sprite.position.set(this.to.x, this.to.y - 0.5, this.to.z + 0.5);
    });
  }

  private buildGround(): void {
    const ground = new Mesh(new CylinderGeometry(7.2, 7.6, 0.5, 48), new MeshLambertMaterial({ color: '#27375f' }));
    ground.scale.z = 0.62;
    ground.position.set(0, -0.26, -0.9);
    const hills = new MeshLambertMaterial({ color: '#1b2350' });
    for (const [x, r] of [[-6, 4.4], [5.5, 4.9], [0, 4]]) {
      const hill = new Mesh(new SphereGeometry(r, 32, 16), hills);
      hill.scale.set(1.5, 0.75, 0.4);
      hill.position.set(x, 0, -6);
      this.root.add(hill);
    }
    const bark = new MeshLambertMaterial({ color: '#6b4a3a' });
    const bough = new Mesh(new CylinderGeometry(0.09, 0.13, 11, 8), bark);
    bough.rotation.z = Math.PI / 2;
    bough.position.set(0, BRANCH_Y - 0.12, BRANCH_Z - 0.1);
    this.root.add(ground, bough);
    const leaf = new MeshLambertMaterial({ color: '#3f7a63' });
    for (const x of BRANCH_X) {
      const twig = new Mesh(new CylinderGeometry(0.04, 0.07, 0.6, 6), bark);
      twig.position.set(x - 0.6, BRANCH_Y + 0.1, BRANCH_Z - 0.1);
      twig.rotation.z = 0.5;
      const tuft = new Mesh(new SphereGeometry(0.16, 8, 6), leaf);
      tuft.scale.set(1.5, 0.7, 0.8);
      tuft.position.set(x - 0.76, BRANCH_Y + 0.4, BRANCH_Z - 0.1);
      this.root.add(twig, tuft);
    }
    const moon = new Mesh(new SphereGeometry(0.75, 32, 16), new MeshBasicMaterial({ color: '#fff3cf' }));
    moon.position.set(3.9, 13.1, -6);
    const halo = new Sprite(
      new SpriteMaterial({ map: glowTexture(), color: '#cdd6ff', blending: AdditiveBlending, opacity: 0.55, depthWrite: false }),
    );
    halo.scale.setScalar(6);
    halo.position.copy(moon.position);
    this.root.add(moon, halo);
  }

  private buildHouses(): void {
    const puffMap = glowTexture();
    for (const h of HOUSES) {
      const node = new Node3D();
      node.position.set(h.x, 0, h.z);
      const walls = new MeshLambertMaterial({ color: WALLS[h.id], emissive: '#ff9a4d', emissiveIntensity: 0 });
      const body = new Mesh(new RoundedBoxGeometry(h.width, h.height, h.depth, 3, 0.09), walls);
      body.position.y = h.height / 2;

      const rise = 0.8;
      const half = h.width / 2 + 0.16;
      const gable = new Shape();
      gable.moveTo(-half, 0);
      gable.lineTo(0, rise);
      gable.lineTo(half, 0);
      gable.closePath();
      const roof = new Mesh(
        new ExtrudeGeometry(gable, { depth: h.depth + 0.24, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 2 }),
        new MeshLambertMaterial({ color: ROOFS[h.id] }),
      );
      roof.position.set(0, h.height - 0.04, -h.depth / 2 - 0.12);

      const chimney = new Mesh(new BoxGeometry(0.3, 0.8, 0.3), new MeshLambertMaterial({ color: '#6d5674' }));
      chimney.position.set(0.72, h.height + 0.45, -0.2);

      const cat = neighborCat(CAT_FUR[h.id]);
      cat.position.set(-0.45, 0, 0.3);
      const smoke = Array.from({ length: 4 }, () => {
        const puff = new Sprite(new SpriteMaterial({ map: puffMap, color: '#c9cdf0', opacity: 0, depthWrite: false }));
        puff.position.z = -0.2;
        return puff;
      });
      node.add(body, roof, chimney, cat, ...smoke);
      this.root.add(node);
      this.houses.push({ walls, cat, smoke, roofY: h.height + rise * 0.8, awake: 0, target: 0 });
    }
  }

  private buildTreesAndLamp(): void {
    const trunk = new MeshLambertMaterial({ color: '#5a4038' });
    const needles = new MeshLambertMaterial({ color: '#2c6656' });
    for (const x of [-1.65, 1.65]) {
      const stem = new Mesh(new CylinderGeometry(0.07, 0.1, 1, 8), trunk);
      stem.position.set(x, 0.5, 0.4);
      this.root.add(stem);
      [0.62, 0.5, 0.36].forEach((r, i) => {
        const layer = new Mesh(new ConeGeometry(r, 0.95, 12), needles);
        layer.position.set(x, 1.25 + i * 0.5, 0.4);
        this.root.add(layer);
      });
    }
    const iron = new MeshLambertMaterial({ color: '#2b2f4a' });
    const post = new Mesh(new CylinderGeometry(0.04, 0.06, LAMP.y, 8), iron);
    post.position.set(LAMP.x, LAMP.y / 2, LAMP.z);
    const bulb = new Mesh(new SphereGeometry(0.17, 16, 12), new MeshBasicMaterial({ color: '#fff0c2' }));
    bulb.position.set(LAMP.x, LAMP.y, LAMP.z);
    const cap = new Mesh(new ConeGeometry(0.22, 0.16, 12), iron);
    cap.position.set(LAMP.x, LAMP.y + 0.2, LAMP.z);
    const halo = new Sprite(
      new SpriteMaterial({ map: glowTexture(), color: '#ffcf85', blending: AdditiveBlending, depthWrite: false }),
    );
    halo.scale.setScalar(2.6);
    halo.position.copy(bulb.position);
    this.root.add(post, bulb, cap, halo);
  }

  private buildLights(): void {
    const shapes: Record<SpotKind, BufferGeometry> = {
      window: new RoundedBoxGeometry(0.27, 0.31, 0.08, 2, 0.04),
      bulb: new SphereGeometry(0.105, 12, 8),
      lantern: new SphereGeometry(0.135, 12, 10),
      star: new OctahedronGeometry(0.13),
    };
    for (const kind of Object.keys(shapes) as SpotKind[]) {
      const spots = this.town.spots.filter((s) => s.kind === kind);
      const mesh = new InstancedMesh(shapes[kind], new MeshBasicMaterial(), spots.length);
      spots.forEach((s, i) => {
        this.place(s.x, s.y, s.z, 1);
        mesh.setMatrixAt(i, this.matrix);
        mesh.setColorAt(i, this.color.set(0, 0, 0));
        this.index[s.id] = i;
      });
      mesh.frustumCulled = false;
      this.lights.set(kind, mesh);
      this.root.add(mesh);
    }
    for (let color = 0; color < 5; color++) {
      const spots = this.town.spots.filter((s) => s.color === color).map((s) => s.id);
      const look = new MeshBasicMaterial({ map: symbolTexture(color), transparent: true, depthWrite: false });
      const mesh = new InstancedMesh(new PlaneGeometry(1, 1), look, spots.length);
      mesh.frustumCulled = false;
      this.symbols.push({ mesh, spots });
      this.root.add(mesh);
    }
    this.setStrongSymbols(false);
  }
}

/** A small cat that pops up on the roof when its house wakes. */
function neighborCat(fur: string): Node3D {
  const cat = new Node3D();
  const look = new MeshLambertMaterial({ color: fur, emissive: fur, emissiveIntensity: 0.35 });
  const head = new Mesh(new SphereGeometry(0.24, 16, 12), look);
  head.scale.set(1.1, 0.92, 0.9);
  head.position.y = 0.2;
  cat.add(head);
  const dark = new MeshBasicMaterial({ color: '#1b1630' });
  for (const side of [-1, 1]) {
    const ear = new Mesh(new ConeGeometry(0.1, 0.2, 4), look);
    ear.position.set(side * 0.15, 0.44, 0);
    ear.rotation.z = -side * 0.25;
    const eye = new Mesh(new SphereGeometry(0.038, 8, 8), dark);
    eye.position.set(side * 0.09, 0.22, 0.21);
    cat.add(ear, eye);
  }
  return cat;
}
