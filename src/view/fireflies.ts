import {
  AdditiveBlending,
  Color,
  DynamicDrawUsage,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Quaternion,
  Scene,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  Vector3,
} from 'three';
import type { Camera } from 'three';
import { BRANCHES, TAIL_SLOT } from '../game/types.ts';
import type { Group } from '../game/types.ts';
import { copy } from './models.ts';
import type { Models } from './models.ts';
import type { Flight } from './playback.ts';
import { countTexture, glowTexture, HEX } from './symbols.ts';

/** The branches lie in a row between the village and the jars. */
export const SLOT_X = [-3.55, -0.4, 2.75];
export const SLOT_Z = 6.25;
const MAX_BUGS = 60;
const MAX_GLOWS = 1500;
const TRAIL = 9;
const SHOWN = 6;
/** Gold, like the lantern in the middle. */
const VISITOR_COLOR = 1;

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
  mouth: (column: number, target: Vector3) => Vector3 = (_c, t) => t;
  spot: (id: number, target: Vector3) => Vector3 = (_i, t) => t;
  spotColor: (id: number) => number = () => 0;
  /** Where firefly `i` sits on Marley's tail. */
  tail: (i: number, target: Vector3) => Vector3 = (_i, t) => t;
  reducedMotion = false;
  /** A firefly that came to play with Marley. */
  visitor: Vector3 | null = null;
  private camera: Camera;
  private bugs: InstancedMesh[];
  private glows: InstancedMesh;
  private colors = HEX.map((h) => new Color(h));
  private flights: Flight[] = [];
  private waiting: Group[] = [];
  private leader = new Vector3();
  /** Where the firefly is that will land next, or null. */
  lead: Vector3 | null = null;
  private leaving: Group[] = [];
  private leaveAge = 0;
  private tags: { sprite: Sprite; key: string; pop: number }[] = [];
  private warning: MeshStandardMaterial[] = [];
  private sparks: Spark[] = [];
  private fireworks = 0;
  private nextFirework = 0;
  private time = 0;
  private counts = HEX.map(() => 0);
  private glowCount = 0;
  private matrix = new Matrix4();
  private scale = new Vector3();
  private turn = new Quaternion();
  private up = new Vector3(0, 1, 0);
  private a = new Vector3();
  private b = new Vector3();
  private p = new Vector3();
  private q = new Vector3();
  private color = new Color();
  private bugScale: number;

  constructor(scene: Scene, models: Models, camera: Camera) {
    this.camera = camera;
    this.bugScale = 1 / models.bug_far.size[1];
    const leafShape = new SphereGeometry(0.23, 12, 8).scale(1, 0.16, 0.5).translate(0.15, 0, 0);
    const leafLook = new MeshStandardMaterial({ color: '#6fae3a', roughness: 0.7 });
    for (let i = 0; i < BRANCHES; i++) {
      const branch = copy(models.branch, 0.62, true);
      branch.scale.setScalar(2.75 / models.branch.size[0]);
      branch.position.set(SLOT_X[i], 0.02, SLOT_Z);
      branch.rotation.y = -0.1;
      branch.material.emissive = new Color('#ff5a3c');
      branch.material.emissiveIntensity = 0;
      this.warning.push(branch.material);
      scene.add(branch);
      // Three leaves at the thin end, as on the reference sheet.
      for (const [x, y, turn, tilt] of [[0.89, 0.43, 0.7, 0.75], [1.2, 0.43, -0.5, 0.6], [1.03, 0.08, -1.3, 0.1]]) {
        const leaf = new Mesh(leafShape, leafLook);
        leaf.position.set(SLOT_X[i] + x, y, SLOT_Z + 0.06);
        leaf.rotation.set(0.5, turn, tilt);
        leaf.castShadow = true;
        scene.add(leaf);
      }
    }
    this.glows = new InstancedMesh(
      new PlaneGeometry(1, 1),
      new MeshBasicMaterial({ map: glowTexture(), blending: AdditiveBlending, transparent: true, depthWrite: false }),
      MAX_GLOWS,
    );
    this.glows.setColorAt(0, this.color);
    this.glows.renderOrder = 10;
    this.bugs = HEX.map((_, color) => {
      const look = models.bug_far.material.clone();
      look.normalMap = null;
      look.color.copy(this.colors[color]).lerp(new Color('#ffffff'), 0.35);
      look.emissive = this.colors[color].clone();
      look.emissiveMap = look.map;
      look.emissiveIntensity = 1.6;
      return new InstancedMesh(models.bug_far.geometry, look, MAX_BUGS);
    });
    for (const mesh of [this.glows, ...this.bugs]) {
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(DynamicDrawUsage);
      scene.add(mesh);
    }
    for (let slot = 0; slot <= TAIL_SLOT; slot++) {
      const sprite = new Sprite(new SpriteMaterial({ depthTest: false, transparent: true }));
      sprite.renderOrder = 13;
      sprite.visible = false;
      scene.add(sprite);
      this.tags.push({ sprite, key: '', pop: 1 });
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
        tag.pop = 0;
      }
      tag.key = key;
    });
  }

  showFlights(flights: Flight[]): void {
    this.flights = flights;
  }

  driftAway(): void {
    this.leaving = this.waiting;
    this.leaveAge = 0;
    this.showWaiting([]);
  }

  sparkle(from: Vector3, color: number, amount: number, power = 1): void {
    if (this.reducedMotion) return;
    for (let i = 0; i < amount; i++) {
      const angle = i * 2.39996;
      const speed = (1.6 + (i % 5) * 0.7) * power;
      this.sparks.push({
        position: from.clone(),
        velocity: new Vector3(Math.cos(angle) * speed, 1.5 + (i % 4) * 0.9 * power, Math.sin(angle) * speed),
        color: this.colors[color],
        size: 0.42,
        age: 0,
        life: 620,
        fall: 7,
      });
    }
  }

  celebrate(): void {
    this.fireworks = this.reducedMotion ? 0 : 10;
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

    // The branches blush red as they fill up.
    const full = this.waiting.filter((g) => g.slot < TAIL_SLOT).length;
    const alarm = full >= BRANCHES - 1 ? (full - BRANCHES + 2) * 0.16 * (0.6 + 0.4 * Math.sin(this.time / 170)) : 0;
    for (const look of this.warning) look.emissiveIntensity = alarm;

    if (this.visitor) {
      this.bug(VISITOR_COLOR, this.visitor, 0.6, this.time / 400);
      this.light(this.visitor, 1.7, VISITOR_COLOR, 0.85 + 0.15 * Math.sin(this.time / 90));
    }
    // A group that is on its way to another place no longer sits here.
    const gone = (slot: number): boolean => this.flights.some((f) => f.event.type === 'move' && f.event.from === slot);
    for (const group of this.waiting) {
      if (gone(group.slot)) continue;
      for (let i = 0; i < Math.min(SHOWN, group.count); i++) {
        this.perch(group.slot, i, Math.min(SHOWN, group.count), this.p);
        this.p.y += Math.abs(Math.sin(this.time / 380 + i * 1.3 + group.slot)) * 0.07;
        this.bug(group.color, this.p, 0.5, 0.5 + Math.sin(this.time / 900 + i * 2) * 0.5);
        this.light(this.p, 1.15, group.color, 0.55 + 0.12 * Math.sin(this.time / 300 + i));
      }
    }
    this.tags.forEach((tag, slot) => {
      tag.sprite.visible = tag.key !== '' && !gone(slot);
      if (!tag.sprite.visible) return;
      tag.pop = Math.min(1, tag.pop + dt / 220);
      const size = 1 + Math.sin(tag.pop * Math.PI) * 0.35;
      tag.sprite.scale.set(1.65 * size, 0.825 * size, 1);
      if (slot === TAIL_SLOT) tag.sprite.position.copy(this.tail(0, this.p)).add(this.q.set(-0.9, 0.75, 0.4));
      else tag.sprite.position.set(SLOT_X[slot] - 0.2, 0.12, SLOT_Z + 0.75);
    });
    if (this.leaving.length > 0) {
      this.leaveAge += dt;
      const t = this.leaveAge / 1500;
      if (t >= 1) this.leaving = [];
      for (const group of this.leaving) {
        for (let i = 0; i < Math.min(SHOWN, group.count); i++) {
          this.perch(group.slot, i, group.count, this.p);
          this.p.x += Math.sin(t * 6 + i) * 0.7;
          this.p.y += t * t * 11;
          this.bug(group.color, this.p, 0.5 * (1 - t * 0.6), i);
          this.light(this.p, 1.1, group.color, 0.6 * (1 - t));
        }
      }
    }
    this.lead = null;
    for (const flight of this.flights) this.fly(flight);

    this.bugs.forEach((mesh, i) => {
      mesh.count = this.counts[i];
      mesh.instanceMatrix.needsUpdate = true;
    });
    this.glows.count = this.glowCount;
    this.glows.instanceMatrix.needsUpdate = true;
    this.glows.instanceColor!.needsUpdate = true;
  }

  private perch(slot: number, i: number, of: number, target: Vector3): Vector3 {
    if (slot === TAIL_SLOT) return this.tail(i, target);
    const row = Math.min(3, of);
    const col = i % 3;
    return target.set(SLOT_X[slot] + (col - (row - 1) / 2) * 0.62, 0.74 + Math.floor(i / 3) * 0.45, SLOT_Z + (i >= 3 ? -0.15 : 0.1));
  }

  private fly(flight: Flight): void {
    const { event } = flight;
    if (event.type !== 'land' && event.type !== 'park' && event.type !== 'move') return;
    const color = event.type === 'land' ? this.spotColor(event.spot) : event.color;
    const copies = event.type !== 'land' ? Math.min(SHOWN, event.count) : 1;
    for (let c = 0; c < copies; c++) {
      if (flight.from === 'jar') this.mouth(flight.column, this.a);
      else this.perch(flight.from, c, 3, this.a);
      if (event.type !== 'land') this.perch(event.slot, c, copies, this.b);
      else this.spot(event.spot, this.b);
      const seed = event.type !== 'land' ? c * 3 : event.spot;
      const t = Math.max(0, Math.min(1, flight.progress * 1.08 - c * 0.02));
      this.path(t, seed, this.p);
      if (c === 0 && t > 0 && t < 0.98 && !this.lead) this.lead = this.leader.copy(this.p);
      this.path(Math.min(1, t + 0.03), seed, this.q);
      this.bug(color, this.p, 0.62, Math.atan2(this.q.x - this.p.x, this.q.z - this.p.z));
      for (let k = 0; k < TRAIL; k++) {
        const back = t - k * 0.03;
        if (back <= 0) break;
        this.path(back, seed, this.p);
        this.light(this.p, 1.35 - k * 0.12, color, (1 - k / TRAIL) * 0.85);
      }
    }
  }

  /** A swooping arc from `a` to `b`. */
  private path(t: number, seed: number, target: Vector3): Vector3 {
    const ease = t * t * (3 - 2 * t);
    const loose = Math.sin(t * Math.PI);
    const side = seed % 2 === 0 ? 1 : -1;
    const wide = 0.9 + (seed % 5) * 0.4;
    return target.set(
      this.a.x + (this.b.x - this.a.x) * ease + Math.sin(t * Math.PI * 1.7) * loose * wide * side,
      this.a.y + (this.b.y - this.a.y) * ease + loose * (2.6 + (seed % 7) * 0.35),
      this.a.z + (this.b.z - this.a.z) * ease + Math.cos(t * Math.PI * 1.3) * loose * 0.5,
    );
  }

  private bug(color: number, p: Vector3, size: number, heading: number): void {
    const i = this.counts[color];
    if (i >= MAX_BUGS) return;
    this.turn.setFromAxisAngle(this.up, heading);
    this.matrix.compose(p, this.turn, this.scale.setScalar(size * this.bugScale));
    this.bugs[color].setMatrixAt(i, this.matrix);
    this.counts[color]++;
  }

  private light(p: Vector3, size: number, color: number | Color, bright: number): void {
    if (this.glowCount >= MAX_GLOWS) return;
    this.matrix.compose(p, this.camera.quaternion, this.scale.setScalar(size));
    this.glows.setMatrixAt(this.glowCount, this.matrix);
    this.color.copy(typeof color === 'number' ? this.colors[color] : color).multiplyScalar(Math.max(0, bright));
    this.glows.setColorAt(this.glowCount++, this.color);
  }

  private moveSparks(dt: number): void {
    if (this.fireworks > 0) {
      this.nextFirework -= dt;
      if (this.nextFirework <= 0) {
        const n = this.fireworks--;
        const from = new Vector3(Math.sin(n * 2.6) * 3.6, 6.4 + ((n * 1.7) % 3), -1.5 + ((n * 1.3) % 2));
        for (let i = 0; i < 54; i++) {
          const up = 1 - (2 * i + 1) / 54;
          const r = Math.sqrt(1 - up * up);
          this.sparks.push({
            position: from.clone(),
            velocity: new Vector3(Math.cos(i * 2.39996) * r, up, Math.sin(i * 2.39996) * r).multiplyScalar(4.6),
            color: this.colors[n % this.colors.length],
            size: 0.5,
            age: 0,
            life: 1300,
            fall: 2.6,
          });
        }
        this.nextFirework = 330;
      }
    }
    const s = dt / 1000;
    for (const spark of this.sparks) {
      spark.age += dt;
      spark.velocity.y -= spark.fall * s;
      spark.velocity.multiplyScalar(1 - 1.1 * s);
      spark.position.addScaledVector(spark.velocity, s);
      this.light(spark.position, spark.size, spark.color, (1 - spark.age / spark.life) * 1.6);
    }
    this.sparks = this.sparks.filter((p) => p.age < p.life);
  }
}

