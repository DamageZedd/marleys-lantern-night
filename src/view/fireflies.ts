import {
  AdditiveBlending,
  Color,
  DoubleSide,
  DynamicDrawUsage,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  PlaneGeometry,
  Quaternion,
  Scene,
  Sprite,
  SpriteMaterial,
  Texture,
  Vector3,
} from 'three';
import { TAIL_SLOT } from '../game/types.ts';
import type { Group } from '../game/types.ts';
import { layer } from './layers.ts';
import type { Art } from './layers.ts';
import type { Flight } from './playback.ts';
import { at } from './stage.ts';
import { countTexture, glowTexture, HEX } from './symbols.ts';

const BRANCH = { x: 1108, y: 535, step: 106, z: 4 };
const PER_BRANCH = 5;
/** Where fireflies sit on Marley's raised tail. */
export const TAIL_PERCHES: [number, number][] = [[752, 1262], [820, 1392], [728, 1508], [812, 1512], [850, 1606]];
const MAX_BUGS = 90;
const MAX_GLOWS = 1400;
const TRAIL = 7;

interface Spark {
  position: Vector3;
  velocity: Vector3;
  color: Color;
  size: number;
  age: number;
  life: number;
  fall: number;
}

/** Every firefly outside a jar: flying, waiting on a branch, or sitting on Marley's tail. */
export class Fireflies {
  /** Set by the scene: where jars pour from and where lights are. */
  mouth: (column: number, target: Vector3) => Vector3 = (_c, t) => t;
  spot: (id: number, target: Vector3) => Vector3 = (_i, t) => t;
  spotColor: (id: number) => number = () => 0;
  reducedMotion = false;
  private bugs: InstancedMesh[];
  private glows: InstancedMesh;
  private colors = HEX.map((h) => new Color(h));
  private flights: Flight[] = [];
  private waiting: Group[] = [];
  private leaving: Group[] = [];
  private leaveAge = 0;
  private tags: { sprite: Sprite; key: string }[] = [];
  private sparks: Spark[] = [];
  private fireworks = 0;
  private nextFirework = 0;
  private time = 0;
  private counts = [0, 0, 0, 0, 0];
  private glowCount = 0;
  private matrix = new Matrix4();
  private scale = new Vector3();
  private turn = new Quaternion();
  private axis = new Vector3(0, 0, 1);
  private a = new Vector3();
  private b = new Vector3();
  private p = new Vector3();
  private color = new Color();

  constructor(scene: Scene, bugMaps: Texture[], branch: Art) {
    for (let i = 0; i < TAIL_SLOT; i++) {
      const y = BRANCH.y + i * BRANCH.step;
      scene.add(layer(branch, { x: BRANCH.x, y: y - 70, scale: 1.08, z: BRANCH.z, relief: 0, order: 30 }, undefined, 1));
    }
    const plane = new PlaneGeometry(1, 1);
    const look = { transparent: true, depthTest: false, depthWrite: false };
    this.glows = new InstancedMesh(plane, new MeshBasicMaterial({ map: glowTexture(), blending: AdditiveBlending, ...look }), MAX_GLOWS);
    this.glows.setColorAt(0, this.color);
    this.glows.renderOrder = 50;
    this.bugs = bugMaps.map((map) => {
      const mesh = new InstancedMesh(plane, new MeshBasicMaterial({ map, side: DoubleSide, ...look }), MAX_BUGS);
      mesh.renderOrder = 51;
      return mesh;
    });
    for (const mesh of [this.glows, ...this.bugs]) {
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(DynamicDrawUsage);
      scene.add(mesh);
    }
    for (let slot = 0; slot <= TAIL_SLOT; slot++) {
      const sprite = new Sprite(new SpriteMaterial({ depthTest: false, transparent: true }));
      sprite.scale.set(0.98, 0.49, 1);
      sprite.renderOrder = 52;
      sprite.visible = false;
      if (slot === TAIL_SLOT) at(905, 1290, 5, sprite.position);
      else at(BRANCH.x - 8, BRANCH.y + slot * BRANCH.step + 28, BRANCH.z + 1, sprite.position);
      scene.add(sprite);
      this.tags.push({ sprite, key: '' });
    }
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

  showFlights(flights: Flight[]): void {
    this.flights = flights;
  }

  /** The waiting fireflies give up and drift away. */
  driftAway(): void {
    this.leaving = this.waiting;
    this.leaveAge = 0;
    this.showWaiting([]);
  }

  /** A burst of sparkles, for example where a jar opens. */
  sparkle(from: Vector3, color: number, amount: number): void {
    if (this.reducedMotion) return;
    for (let i = 0; i < amount; i++) {
      const angle = i * 2.39996;
      const speed = 1.4 + (i % 5) * 0.6;
      this.sparks.push({
        position: from.clone(),
        velocity: new Vector3(Math.cos(angle) * speed, Math.abs(Math.sin(angle)) * speed * 1.7 + 1, 0),
        color: this.colors[color],
        size: 0.3,
        age: 0,
        life: 650,
        fall: 4,
      });
    }
  }

  celebrate(): void {
    this.fireworks = this.reducedMotion ? 0 : 11;
    this.nextFirework = 0;
  }

  reset(): void {
    this.sparks = [];
    this.fireworks = 0;
    this.leaving = [];
    this.flights = [];
    this.showWaiting([]);
  }

  update(dtMs: number): void {
    const dt = Math.min(dtMs, 50);
    this.time += dt;
    this.counts.fill(0);
    this.glowCount = 0;
    this.moveSparks(dt);

    for (const group of this.waiting) {
      for (let i = 0; i < Math.min(PER_BRANCH, group.count); i++) {
        this.perch(group.slot, i, this.p);
        this.p.y += Math.abs(Math.sin(this.time / 420 + i * 1.3 + group.slot)) * 0.05;
        this.bug(group.color, this.p, 0.52, i % 2 === 0 ? -1 : 1, 0);
        this.light(this.p, 0.95, group.color, 0.5 + 0.12 * Math.sin(this.time / 300 + i));
      }
    }
    if (this.leaving.length > 0) {
      this.leaveAge += dt;
      const t = this.leaveAge / 1500;
      if (t >= 1) this.leaving = [];
      for (const group of this.leaving) {
        for (let i = 0; i < Math.min(PER_BRANCH, group.count); i++) {
          this.perch(group.slot, i, this.p);
          this.p.x += Math.sin(t * 6 + i) * 0.5 - t * 1.5;
          this.p.y += t * t * 7;
          this.bug(group.color, this.p, 0.52 * (1 - t * 0.6), -1, 0);
          this.light(this.p, 0.95, group.color, 0.55 * (1 - t));
        }
      }
    }
    for (const flight of this.flights) this.fly(flight);

    this.bugs.forEach((mesh, i) => {
      mesh.count = this.counts[i];
      mesh.instanceMatrix.needsUpdate = true;
    });
    this.glows.count = this.glowCount;
    this.glows.instanceMatrix.needsUpdate = true;
    this.glows.instanceColor!.needsUpdate = true;
  }

  /** The place of one firefly on a branch or on the tail. */
  private perch(slot: number, i: number, target: Vector3): Vector3 {
    if (slot === TAIL_SLOT) return at(...TAIL_PERCHES[i % PER_BRANCH], 4, target);
    const lift = [46, 34, 10, 14, 34][i % PER_BRANCH];
    return at(BRANCH.x + 68 + i * 54, BRANCH.y + slot * BRANCH.step - lift, BRANCH.z + 1, target);
  }

  private fly(flight: Flight): void {
    const { event } = flight;
    if (event.type !== 'land' && event.type !== 'park') return;
    const park = event.type === 'park';
    const color = event.type === 'park' ? event.color : this.spotColor(event.spot);
    const copies = event.type === 'park' ? Math.min(PER_BRANCH, event.count) : 1;
    for (let c = 0; c < copies; c++) {
      if (flight.from === 'jar') this.mouth(flight.column, this.a);
      else this.perch(flight.from, c, this.a);
      if (event.type === 'park') this.perch(event.slot, c, this.b);
      else this.spot(event.spot, this.b);
      const seed = event.type === 'park' ? c * 3 : event.spot;
      const t = Math.max(0, Math.min(1, flight.progress * 1.08 - c * 0.02));
      this.path(t, seed, this.p);
      const ahead = this.path(Math.min(1, t + 0.03), seed, this.b.clone()).x - this.p.x;
      if (!park || t < 1) this.bug(color, this.p, 0.78 - t * 0.2, ahead > 0 ? 1 : -1, 0.25 * Math.sin(t * 9 + seed));
      for (let k = 0; k < TRAIL; k++) {
        const back = t - k * 0.035;
        if (back <= 0) break;
        this.path(back, seed, this.p);
        this.light(this.p, 0.95 - k * 0.1, color, (1 - k / TRAIL) * 0.75);
      }
    }
  }

  /** A swooping path from `a` to `b`. */
  private path(t: number, seed: number, target: Vector3): Vector3 {
    const ease = t * t * (3 - 2 * t);
    const loose = Math.sin(t * Math.PI);
    const side = seed % 2 === 0 ? 1 : -1;
    const wide = 1.1 + (seed % 5) * 0.42;
    target.set(
      this.a.x + (this.b.x - this.a.x) * ease + Math.sin(t * Math.PI * 1.6) * loose * wide * side,
      this.a.y + (this.b.y - this.a.y) * ease + loose * (1.6 + (seed % 7) * 0.32),
      this.a.z + (this.b.z - this.a.z) * ease + loose * 2.5,
    );
    return target;
  }

  private bug(color: number, p: Vector3, size: number, face: number, roll: number): void {
    const mesh = this.bugs[color];
    const i = this.counts[color];
    if (i >= MAX_BUGS) return;
    this.turn.setFromAxisAngle(this.axis, roll);
    // The painted firefly looks left.
    this.matrix.compose(p, this.turn, this.scale.set(-face * size, size * 0.96, 1));
    mesh.setMatrixAt(i, this.matrix);
    this.counts[color]++;
  }

  private light(p: Vector3, size: number, color: number | Color, bright: number): void {
    if (this.glowCount >= MAX_GLOWS) return;
    this.turn.identity();
    this.matrix.compose(p, this.turn, this.scale.setScalar(size));
    this.glows.setMatrixAt(this.glowCount, this.matrix);
    this.color.copy(typeof color === 'number' ? this.colors[color] : color).multiplyScalar(Math.max(0, bright));
    this.glows.setColorAt(this.glowCount++, this.color);
  }

  private moveSparks(dt: number): void {
    if (this.fireworks > 0) {
      this.nextFirework -= dt;
      if (this.nextFirework <= 0) {
        const n = this.fireworks--;
        const from = at(250 + ((n * 397) % 950), 380 + ((n * 211) % 620), 6);
        for (let i = 0; i < 46; i++) {
          const up = 1 - (2 * i + 1) / 46;
          const r = Math.sqrt(1 - up * up);
          this.sparks.push({
            position: from.clone(),
            velocity: new Vector3(Math.cos(i * 2.39996) * r, up, 0).multiplyScalar(4.4),
            color: this.colors[n % 5],
            size: 0.42,
            age: 0,
            life: 1300,
            fall: 2.4,
          });
        }
        this.nextFirework = 340;
      }
    }
    const s = dt / 1000;
    for (const spark of this.sparks) {
      spark.age += dt;
      spark.velocity.y -= spark.fall * s;
      spark.velocity.multiplyScalar(1 - 1.1 * s);
      spark.position.addScaledVector(spark.velocity, s);
      const left = 1 - spark.age / spark.life;
      this.light(spark.position, spark.size, spark.color, left * 1.5);
    }
    this.sparks = this.sparks.filter((p) => p.age < p.life);
  }
}
