import {
  AdditiveBlending,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  Group,
  InstancedMesh,
  LatheGeometry,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  Quaternion,
  Scene,
  SphereGeometry,
  Vector2,
  Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { onScreen } from '../game/levels.ts';
import type { Level } from '../game/levels.ts';
import { rng } from '../game/random.ts';
import { reachable } from '../game/rules.ts';
import type { Season } from '../game/village.ts';
import { copy } from './models.ts';
import { boardSize } from './growth.ts';
import type { Models } from './models.ts';
import { ground, streamPoints, toTexture, wood } from './paint.ts';
import { glowTexture, HEX, ringTexture, startTexture, symbolTexture } from './symbols.ts';

/** Half the diagonal of the tray in the scene, whatever the size of the village. */
const REACH = 5.35;
const TRAY_TOP = 1.05;
/** About how high the houses are, in village units. */
const HOUSE_HIGH = 1.5;
const ORB = 0.3;
const PICK_MS = 2200;
const UP = new Vector3(0, 1, 0);
/** The way to the camera, in the village. Lanterns are drawn this far toward it, so they look the same but no roof covers them. */
const TOWARD_FRONT = new Vector3(0.5, Math.SQRT1_2, 0.5).multiplyScalar(1.3);
const TILT = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 4);
const WIRE = new Color('#f3e6cf');
const WIRE_READY = new Color('#ffe2a0').multiplyScalar(1.15);
const WIRE_LIT = new Color('#ffcf4a').multiplyScalar(1.5);
const WIRE_CHOSEN = new Color('#ffffff').multiplyScalar(2);
const WOOD = toLazy(() => toTexture(wood('#8a5530', '#3f2210', 3, 8), 1));
const TINTS: Record<Season, string> = { spring: '#ffd9ee', summer: '#ffffff', autumn: '#ffb060', winter: '#dff0ff' };
const ROOFS = ['#ffffff', '#ffd2b8', '#e9d8ff', '#cfe6ff'];

function toLazy<T>(make: () => T): () => T {
  let made: T | undefined;
  return () => (made ??= make());
}

/** One village on its wooden tray, with a lantern for every light. */
export class TownView {
  readonly root = new Group();
  /** Never drawn: the space the village and its tray take up, for fingers to grab. */
  readonly grip = new Mesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial());
  private level!: Level;
  private models: Models;
  private built = new Group();
  private scale = 1;
  private orbs!: InstancedMesh;
  private glows!: InstancedMesh;
  private halos!: InstancedMesh;
  private marks: { mesh: InstancedMesh; spots: number[] }[] = [];
  private colors = HEX.map((h) => new Color(h));
  private lit!: Float32Array;
  private wanted!: Float32Array;
  private flash!: Float32Array;
  private hint!: Float32Array;
  /** 1 for lanterns that light could reach next, fading to 0 for the ones that are still too far. */
  private ready!: Float32Array;
  private next = new Set<number>();
  /** Sparks that run along the wires, from the light to the lanterns that come next. */
  private sparks!: InstancedMesh;
  /** The golden lantern in the middle, where everything begins. */
  private heart!: { group: Group; orb: Mesh; glow: Mesh; rings: Mesh<PlaneGeometry, MeshBasicMaterial>[]; flag: Mesh<PlaneGeometry, MeshBasicMaterial> };
  /** Wires between lanterns that are next to each other. -1 stands for the lamp in the square. */
  private links: [number, number][] = [];
  private wires!: InstancedMesh;
  /** A dark edge around each wire, so it shows on snow as well as on grass. */
  private casings!: InstancedMesh;
  private picked: number | null = null;
  private pickedFor = 0;
  private near = new Set<number>();
  private along = new Vector3();
  private wireTurn = new Quaternion();
  private wireSize = new Vector3();
  private sails: Mesh[] = [];
  private houses: { mesh: Mesh<never, MeshStandardMaterial> | Mesh; look: MeshStandardMaterial; spots: number[]; awake: number }[] = [];
  private water: MeshStandardMaterial | null = null;
  private strong = false;
  private darkFor = 0;
  private time = 0;
  private rise = 0;
  /** Lanterns stay big enough to read when the village is large. */
  private orbScale = 1;
  /** Many lights together would wash out the colors, so each one shines less in a big village. */
  private shareOfLight = 1;
  private matrix = new Matrix4();
  private position = new Vector3();
  private size = new Vector3();
  private turn = new Quaternion();
  /** The way to the camera, in the village. It changes as the village turns. */
  private toward = TOWARD_FRONT.clone();
  /** The same way along the ground, one step across and one step deep when seen from the front. */
  private front = new Vector3(1, 0, 1);
  private faceCamera = new Quaternion();
  private markTurn = new Quaternion();
  private flat = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2);
  private color = new Color();
  private gray = new Color('#4d4b5c');

  constructor(scene: Scene, models: Models) {
    this.models = models;
    this.root.rotation.y = -Math.PI / 4;
    this.root.position.y = TRAY_TOP;
    this.grip.visible = false;
    this.root.add(this.built);
    this.setTurn(0, 1);
    scene.add(this.root);
  }

  /** Turns the village on its stand by `angle`. Lanterns, wires and signs keep facing the camera. */
  setTurn(angle: number, size: number): void {
    this.root.rotation.y = angle - Math.PI / 4;
    this.root.scale.setScalar(this.scale * size);
    this.toward.copy(TOWARD_FRONT).applyAxisAngle(UP, -angle);
    this.front.set(1, 0, 1).applyAxisAngle(UP, -angle);
    this.faceCamera.setFromAxisAngle(UP, Math.PI / 4 - angle);
    this.markTurn.copy(this.faceCamera).multiply(TILT);
  }

  /** Builds the village for a level and puts every lantern out. */
  show(level: Level): void {
    this.dispose();
    this.level = level;
    this.scale = (REACH * boardSize(level.number)) / (level.village.half * Math.SQRT2 * 1.06);
    this.root.scale.setScalar(this.scale);
    // As big as the space between the lanterns allows.
    this.orbScale = Math.max(0.85, Math.min(0.95 / this.scale, closest(level) * 1.45));
    this.shareOfLight = Math.min(1, Math.sqrt(9 / level.town.spots.length));
    this.rise = 0;
    this.buildTray();
    this.buildTown();
    this.buildLanterns();
    this.reset();
  }

  get lightScale(): number {
    return this.scale;
  }

  /** Where a lantern is in the scene. */
  spotPosition(id: number, target: Vector3): Vector3 {
    const s = this.level.town.spots[id];
    this.root.updateWorldMatrix(true, false);
    return target.set(s.x, s.y, s.z).add(this.toward).applyMatrix4(this.root.matrixWorld);
  }

  setLit(spot: number): void {
    this.wanted[spot] = 1;
    this.flash[spot] = 1;
    this.lookAhead();
  }

  private lookAhead(): void {
    this.next = new Set(reachable(this.level.town, this.wanted));
  }

  /** Shows where a jar would send its fireflies. */
  showHint(spots: number[]): void {
    this.hint.fill(0);
    for (const id of spots) this.hint[id] = 1;
  }

  /** Points out a lantern and everything it is linked to, for a moment. */
  pick(spot: number | null): void {
    this.picked = spot;
    this.pickedFor = spot === null ? 0 : PICK_MS;
    this.near = new Set(spot === null ? [] : [spot, ...this.level.town.spots[spot].neighbors]);
  }

  setStrongSymbols(on: boolean): void {
    this.strong = on;
  }

  goDark(ms: number): void {
    this.darkFor = ms;
  }

  /** How much of the village is lit, from 0 to 1. */
  get share(): number {
    return this.lit.reduce((sum, l) => sum + l, 0) / this.lit.length;
  }

  reset(): void {
    for (const a of [this.lit, this.wanted, this.flash, this.hint]) a.fill(0);
    this.darkFor = 0;
    this.pick(null);
    for (const h of this.houses) h.awake = 0;
    this.lookAhead();
    this.ready.fill(0);
  }

  update(dtMs: number): void {
    const dt = Math.min(dtMs, 50);
    this.time += dt;
    // A new village pops up out of the tray.
    this.rise = Math.min(1, this.rise + dt / 700);
    const t = this.rise - 1;
    this.built.scale.y = Math.max(0.01, 1 + 2.4 * t * t * t + 1.4 * t * t);

    if (this.darkFor > 0) {
      this.darkFor -= dt;
      const farthest = Math.max(...this.level.town.distance);
      this.level.town.distance.forEach((d, i) => {
        if (d > (this.darkFor / 1200) * farthest) this.wanted[i] = 0;
      });
    }
    const { spots } = this.level.town;
    this.pickedFor = Math.max(0, this.pickedFor - dt);
    if (this.pickedFor === 0) this.picked = null;
    for (let i = 0; i < spots.length; i++) {
      this.lit[i] += (this.wanted[i] - this.lit[i]) * Math.min(1, dt / 120);
      this.flash[i] *= Math.exp(-dt / 230);
      this.ready[i] += ((this.next.has(i) && this.darkFor <= 0 ? 1 : 0) - this.ready[i]) * Math.min(1, dt / 260);
      this.place(i);
    }
    this.links.forEach((link, i) => this.placeWire(link, i));
    this.placeHeart();
    this.sparks.instanceMatrix.needsUpdate = true;
    this.wires.instanceMatrix.needsUpdate = this.casings.instanceMatrix.needsUpdate = true;
    this.wires.instanceColor!.needsUpdate = true;
    for (const mesh of [this.orbs, this.glows, this.halos, ...this.marks.map((m) => m.mesh)]) mesh.instanceMatrix.needsUpdate = true;
    for (const mesh of [this.orbs, this.glows, this.halos]) mesh.instanceColor!.needsUpdate = true;

    for (const h of this.houses) {
      const done = h.spots.length === 0 ? this.share > 0.98 : h.spots.every((s) => this.wanted[s] === 1);
      h.awake += ((done ? 1 : 0) - h.awake) * Math.min(1, dt / 300);
      h.look.emissiveIntensity = 0.03 + h.awake * 0.75;
    }
    for (const s of this.sails) s.rotation.z = this.time / 1900;
    if (this.water) this.water.normalMap?.offset.set(this.time / 14000, this.time / 9000);
  }

  private place(i: number): void {
    const spot = this.level.town.spots[i];
    const s = { x: spot.x + this.toward.x, y: spot.y + this.toward.y, z: spot.z + this.toward.z, color: spot.color };
    const base = this.colors[s.color];
    const lit = this.lit[i];
    const flash = this.flash[i];
    const chosen = this.picked !== null && this.near.has(i) ? Math.min(1, this.pickedFor / 250) : 0;
    // Lanterns that come next breathe; the ones too far away stay small and dim.
    const ready = this.ready[i];
    const breath = 0.5 + 0.5 * Math.sin(this.time / 260 + i * 0.9);
    const grow = (0.72 + ready * (0.20 + 0.09 * breath) + chosen * (0.34 + 0.08 * Math.sin(this.time / 110)) + lit * 0.38 + flash * 0.6 + this.hint[i] * 0.4) * this.orbScale;
    const y = s.y + this.hint[i] * 0.07;

    // Every lantern that is out looks the same, in its own dim color. Lit ones shine.
    this.matrix.compose(this.position.set(s.x, y, s.z), this.turn, this.size.setScalar(grow));
    this.orbs.setMatrixAt(i, this.matrix);
    this.color.copy(this.gray).lerp(base, Math.max(lit, 0.34 + ready * 0.6)).multiplyScalar(0.40 + ready * (0.42 + 0.14 * breath) + chosen * 0.45 + lit * 0.95 + flash * 1.2);
    this.orbs.setColorAt(i, this.color);

    const shine = (lit * 1.55 + ready * (0.18 + 0.25 * breath) + this.hint[i] * 1.2 + flash * 2.2) * (1 + 0.05 * Math.sin(this.time / 330 + i * 1.7));
    this.matrix.compose(this.position.set(s.x + 0.12 * this.front.x, y + 0.05, s.z + 0.12 * this.front.z), this.faceCamera, this.size.setScalar(0.9 + shine * 0.95));
    this.glows.setMatrixAt(i, this.matrix);
    this.color.copy(base).multiplyScalar(lit * Math.max(0.36, 0.55 * this.shareOfLight) + ready * (0.07 + 0.09 * breath) + this.hint[i] * 0.7 + flash * 0.8);
    this.glows.setColorAt(i, this.color);

    this.matrix.compose(this.position.set(spot.x, 0.035, spot.z), this.flat, this.size.setScalar(2.9 * (lit + flash * 0.5) + 0.001));
    this.halos.setMatrixAt(i, this.matrix);
    this.color.copy(base).lerp(this.colors[1], 0.45).multiplyScalar(lit * 0.4 * this.shareOfLight + flash * 0.25);
    this.halos.setColorAt(i, this.color);

    const mark = this.marks[s.color];
    const size = (this.strong ? 0.5 : 0.36) * grow * (1 - lit * 0.4);
    this.matrix.compose(this.position.set(s.x + 0.165 * grow * this.front.x, y + 0.23 * grow, s.z + 0.165 * grow * this.front.z), this.markTurn, this.size.setScalar(size));
    mark.mesh.setMatrixAt(mark.spots.indexOf(i), this.matrix);
  }

  /** Draws one wire between two lanterns, from edge to edge. It glows once both of them are lit. */
  private placeWire([a, b]: [number, number], i: number): void {
    const { spots } = this.level.town;
    const { start } = this.level.village;
    const p = spots[a];
    const q = b < 0 ? start : spots[b];
    const lit = Math.min(this.lit[a], b < 0 ? 1 : this.lit[b]);
    const chosen = this.picked !== null && (a === this.picked || b === this.picked) ? Math.min(1, this.pickedFor / 250) : 0;
    this.along.set(q.x - p.x, q.y - p.y, q.z - p.z);
    const long = this.along.length();
    const edge = ORB * 0.9 * this.orbScale;
    const free = Math.max(0.05, long - edge * 2);
    this.along.divideScalar(long);
    this.wireTurn.setFromUnitVectors(UP, this.along);
    const thick = (1 + lit * 0.35 + chosen * 1.3) * (0.5 / this.scale);
    this.position.set((p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2).add(this.toward);
    this.matrix.compose(this.position, this.wireTurn, this.wireSize.set(thick, free, thick));
    this.wires.setMatrixAt(i, this.matrix);
    this.matrix.compose(this.position, this.wireTurn, this.wireSize.set(thick * 2.1, free, thick * 2.1));
    this.casings.setMatrixAt(i, this.matrix);
    this.color.copy(WIRE).lerp(WIRE_LIT, lit).lerp(WIRE_CHOSEN, chosen);
    // The way ahead: a wire from the light to a lantern that comes next, with a spark running outward.
    const [from, to] = b < 0 || this.lit[b] > 0.5 ? [q, a] : [p, b];
    const source = b < 0 ? 1 : Math.max(this.lit[a], this.lit[b]);
    const way = to < 0 ? 0 : this.ready[to] * (source > 0.5 ? 1 : 0) * (1 - lit);
    if (way > 0.01) this.color.lerp(WIRE_READY, way);
    this.wires.setColorAt(i, this.color);
    const run = (this.time / 1050 + i * 0.37) % 1;
    const goal = to < 0 ? p : spots[to];
    this.position.set(from.x + (goal.x - from.x) * run, from.y + (goal.y - from.y) * run, from.z + (goal.z - from.z) * run).addScaledVector(this.toward, 1.06);
    this.matrix.compose(this.position, this.faceCamera, this.wireSize.setScalar(Math.max(0.0001, way * Math.sin(run * Math.PI) * 0.95 * this.orbScale)));
    this.sparks.setMatrixAt(i, this.matrix);
  }

  /** The middle lantern beats like a heart. Its flag stays until the first lights are on. */
  private placeHeart(): void {
    const { group, orb: ball, glow, rings, flag } = this.heart;
    const { start } = this.level.village;
    group.position.set(start.x, start.y, start.z).add(this.toward);
    for (const flat of [glow, flag, ...rings]) flat.quaternion.copy(this.markTurn);
    const beat = Math.max(0, Math.sin(this.time / 420)) ** 6;
    const dark = this.darkFor > 0 ? 0.35 : 1;
    ball.scale.setScalar((1.42 + 0.10 * beat) * this.orbScale);
    glow.scale.setScalar((3.0 + 0.7 * beat) * this.orbScale * dark);
    rings.forEach((ring, i) => {
      const t = (this.time / 2100 + i / rings.length) % 1;
      ring.scale.setScalar((1.1 + t * 3.1) * this.orbScale);
      ring.material.opacity = 0.85 * (1 - t) ** 1.5 * Math.min(1, t * 8) * (this.share > 0.97 ? 0 : 1);
    });
    const waiting = this.wanted.every((w) => w === 0) && this.darkFor <= 0 ? 1 : 0;
    flag.material.opacity += (waiting - flag.material.opacity) * 0.12;
    flag.visible = flag.material.opacity > 0.02;
    flag.scale.setScalar(1.75 * this.orbScale * (0.94 + 0.05 * Math.sin(this.time / 300)));
    flag.position.y = (1.02 + 0.07 * Math.sin(this.time / 300)) * this.orbScale;
    group.visible = this.rise > 0.5;
  }

  private buildHeart(): void {
    const group = new Group();
    const flat = (map: MeshBasicMaterial['map'], color: string, order: number, add = true): Mesh<PlaneGeometry, MeshBasicMaterial> => {
      const mesh = new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ map, color, transparent: true, depthWrite: false, ...(add ? { blending: AdditiveBlending } : {}) }));
      mesh.renderOrder = order;
      group.add(mesh);
      return mesh;
    };
    const glow = flat(glowTexture(), '#b86a14', 5);
    const gold = new Mesh(orb(), new MeshStandardMaterial({ color: '#ffb52e', emissive: '#ff8a0a', emissiveIntensity: 0.42, roughness: 0.2, envMapIntensity: 2.4 }));
    group.add(gold);
    const ring = ringTexture();
    const rings = [0, 1].map(() => flat(ring, '#ffd46a', 6));
    const flag = flat(startTexture(), '#ffffff', 9, false);
    flag.geometry = new PlaneGeometry(1, 0.5);
    flag.material.depthTest = false;
    flag.material.opacity = 0;
    this.heart = { group, orb: gold, glow, rings, flag };
    this.root.add(group);
  }

  private buildTray(): void {
    const { village, number } = this.level;
    const size = village.half * 2;
    const N = Math.min(176, 24 * village.cells);
    const land = new PlaneGeometry(size, size, N, N).rotateX(-Math.PI / 2);
    const position = land.getAttribute('position') as BufferAttribute;
    const flow = streamPoints(village);
    const random = rng(number + 40);
    const bumps = Array.from({ length: 12 }, () => [(random() - 0.5) * size, (random() - 0.5) * size, random() * 0.05]);
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i);
      const z = position.getZ(i);
      let y = 0;
      for (const [bx, bz, h] of bumps) y += h * Math.exp(-((x - bx) ** 2 + (z - bz) ** 2));
      const near = flow.length ? Math.sqrt(Math.min(...flow.map((p) => (p.x - x) ** 2 + (p.z - z) ** 2))) : 9;
      const bank = Math.min(1, Math.max(0, (near - 0.62) / 0.42));
      y = y * bank - 0.42 * (1 - bank * bank * (3 - 2 * bank));
      const edge = Math.min(village.half - Math.abs(x), village.half - Math.abs(z));
      if (edge < 0.02) y -= 0.05;
      position.setY(i, y);
    }
    land.computeVertexNormals();
    const grass = new Mesh(land, new MeshStandardMaterial({ map: toTexture(ground(village, number)), roughness: 0.95 }));
    grass.receiveShadow = true;

    // A slice of soil shows under the grass, and follows the bed of the stream.
    const soil = new Mesh(soilEdge(position, N + 1, 0.5 / this.scale), new MeshStandardMaterial({ vertexColors: true, roughness: 1, side: 2 }));
    soil.receiveShadow = true;
    const frame = new MeshStandardMaterial({ map: WOOD(), roughness: 0.48 });
    this.built.add(grass, soil);
    // The tray looks equally thick, however large the village on it is.
    const real = 1 / this.scale;
    for (const [height, wide, y] of [[0.3, 0.38, 0.15], [0.24, 0.26, 0.4], [0.12, 0.14, 0.57]] as const) {
      const step = new Mesh(new RoundedBoxGeometry(size + wide * real, height * real, size + wide * real, 4, 0.045 * real), frame);
      step.position.y = (y - TRAY_TOP) * real;
      step.castShadow = step.receiveShadow = true;
      this.root.add(step);
    }

    this.grip.scale.set(size + 0.38 * real, TRAY_TOP * real + HOUSE_HIGH, size + 0.38 * real);
    this.grip.position.y = (HOUSE_HIGH - TRAY_TOP * real) / 2;
    this.root.add(this.grip);

    if (flow.length) {
      const surface = new BoxGeometry(size - 0.02, 0.3, size - 0.02).translate(0, -0.15, 0);
      const ripples = toTexture(ripple(), 2.4);
      ripples.colorSpace = '';
      this.water = new MeshStandardMaterial({
        color: village.season === 'winter' ? '#a9d6ee' : '#3f9fb8',
        roughness: 0.12,
        metalness: 0.05,
        normalMap: ripples,
        normalScale: new Vector2(0.35, 0.35),
        transparent: true,
        opacity: 0.8,
      });
      const mesh = new Mesh(surface, this.water);
      mesh.position.y = -0.14;
      mesh.receiveShadow = true;
      this.root.add(mesh);
    } else this.water = null;
  }

  private buildTown(): void {
    const { village, town } = this.level;
    this.houses = [];
    this.sails = [];
    // Big villages use light models. Up close or far away, the pictures on them are the same.
    const light = village.cells >= 7;
    const pickModel = (name: 'cottage_a' | 'cottage_b' | 'bakery' | 'flowers' | 'inn' | 'clock' | 'windmill' | 'tree') => this.models[light && name !== 'windmill' ? (`${name}_lite` as const) : name];
    for (const h of village.houses) {
      const cottage = h.kind === 'cottage' || h.kind === 'cottage2';
      const model = pickModel(h.kind === 'cottage' ? 'cottage_a' : h.kind === 'cottage2' ? 'cottage_b' : h.kind);
      const mesh = copy(model, cottage ? 1.98 : model.size[1], true);
      // The best corner of the model faces the camera. A mirrored copy gives a second look.
      mesh.rotation.y = cottage === !h.turn ? Math.PI / 2 : 0;
      if (h.turn) mesh.scale.x *= -1;
      if (h.kind === 'windmill') {
        const sails = copy(this.models.sails, this.models.sails.size[1]);
        sails.position.set(0, 2.3, 0.86);
        this.sails.push(sails);
        mesh.add(sails);
      }
      mesh.position.set(h.x, -0.02, h.z);
      const look = mesh.material;
      look.color.set(cottage ? ROOFS[h.paint] : '#ffffff');
      look.emissive = new Color('#ffb45e');
      look.emissiveMap = look.map;
      const spots = town.spots.filter((s) => s.kind === 'house' && Math.hypot(s.x - h.x, s.z - h.z) < 1.35).map((s) => s.id);
      this.houses.push({ mesh, look, spots, awake: 0 });
      this.built.add(mesh);
    }
    const leaves = this.models.tree.material.clone();
    leaves.color.set(TINTS[village.season]);
    // Snow brightens the leaves, and blossoms turn them pink.
    if (village.season === 'winter') leaves.emissive.set('#5d7488');
    if (village.season === 'spring') {
      leaves.color.set('#ff9fc0');
      leaves.emissive.set('#a8476c');
    }
    const shrubs = this.models.bush.material.clone();
    shrubs.color.copy(leaves.color);
    shrubs.emissive.copy(leaves.emissive);
    const forest = new Copies();
    const round = copy(pickModel('tree'), 1);
    round.material = leaves;
    // Shadows this small are hard to see and slow to draw.
    round.castShadow = !light;
    const fir = pine(village.season, 1);
    for (const t of village.trees) {
      if (t.pine) forest.add(fir, t.x, -0.02, t.z, t.turn, t.size);
      else forest.add(round, t.x, -0.02, t.z, Math.PI / 4 + (t.turn - 2) * 0.12, 2.25 * t.size);
    }
    for (const b of village.bridges) {
      const mesh = copy(this.models.bridge, 1.05);
      mesh.scale.setScalar((CELL_WIDE / Math.max(this.models.bridge.size[0], this.models.bridge.size[2])) * 1.05);
      mesh.position.set(b.x, -0.1, b.z);
      mesh.rotation.y = b.turn ? Math.PI / 2 : 0;
      this.built.add(mesh);
    }
    // Bushes and flowers fill the free ground.
    const random = rng(this.level.number * 13 + 1);
    const taken = [...village.houses, ...village.trees, village.start, ...village.stream, ...village.bridges];
    const petals = ['#ff8fb1', '#ffe07a', '#ffffff', '#c9a2ff'];
    const flower = new SphereGeometry(0.055, 6, 4);
    const blooms = petals.map((color) => new Mesh(flower, new MeshStandardMaterial({ color, roughness: 0.7 })));
    const bush = copy(this.models.bush, 1);
    bush.material = shrubs;
    bush.castShadow = false;
    for (let i = 0; i < village.cells * village.cells * 4; i++) {
      const x = (random() - 0.5) * (village.half * 2 - 0.7);
      const z = (random() - 0.5) * (village.half * 2 - 0.7);
      const free = Math.min(...taken.map((p) => Math.hypot(p.x - x, p.z - z)));
      if (free < 1.25) continue;
      if (i % 4 === 0) {
        // A bush is the crown of a tree, with its trunk below the ground.
        const height = 1 + random() * 0.4;
        forest.add(bush, x, -height * 0.46, z, Math.PI / 4, height);
      } else if (village.season !== 'winter') {
        const bloom = blooms[Math.floor(random() * 4)];
        for (let k = 0; k < 4; k++) forest.add(bloom, x + (random() - 0.5) * 0.4, 0.07 + random() * 0.05, z + (random() - 0.5) * 0.4, 0, 1);
      }
    }
    forest.build(this.built);
    // The village square: a stone basin around a lamp that never goes out.
    const stone = new MeshStandardMaterial({ color: '#a59eab', roughness: 0.9 });
    const basin = new Mesh(new LatheGeometry([[0, 0.02], [0.62, 0.02], [0.66, 0.1], [0.6, 0.3], [0.5, 0.32], [0.46, 0.16], [0, 0.14]].map(([r, y]) => new Vector2(r, y)), 28), stone);
    basin.castShadow = basin.receiveShadow = true;
    const lamp = copy(this.models.lamp, 1.55, true);
    lamp.material.emissive = new Color('#ffc65e');
    lamp.material.emissiveMap = lamp.material.map;
    lamp.material.emissiveIntensity = 0.5;
    lamp.position.y = 0.12;
    const heart = new Mesh(new SphereGeometry(0.13, 14, 10), new MeshBasicMaterial({ color: '#ffe9ae' }));
    heart.position.y = 1.3;
    const shine = new Mesh(new PlaneGeometry(2.6, 2.6), new MeshBasicMaterial({ map: glowTexture(), color: '#ffc065', transparent: true, blending: AdditiveBlending, depthWrite: false }));
    shine.position.y = 1.3;
    shine.quaternion.copy(this.faceCamera);
    const square = new Group();
    square.add(basin, lamp, heart, shine);
    square.position.set(village.start.x, 0, village.start.z);
    this.built.add(square);

    // Posts and hooks hold the lanterns up.
    const iron = new MeshStandardMaterial({ color: '#33303f', roughness: 0.5, metalness: 0.5 });
    const posts = town.spots.filter((s) => s.kind === 'post');
    if (posts.length) {
      const mesh = new InstancedMesh(new CylinderGeometry(0.035, 0.06, 0.8, 8).translate(0, 0.4, 0), iron, posts.length);
      posts.forEach((s, i) => mesh.setMatrixAt(i, this.matrix.makeTranslation(s.x, 0, s.z)));
      mesh.castShadow = true;
      mesh.frustumCulled = false;
      this.built.add(mesh);
    }
  }

  private buildLanterns(): void {
    const { spots } = this.level.town;
    const n = spots.length;
    [this.lit, this.wanted, this.flash, this.hint, this.ready] = Array.from({ length: 5 }, () => new Float32Array(n));
    const glass = new MeshStandardMaterial({ roughness: 0.22, metalness: 0, envMapIntensity: 2.2 });
    // Lanterns glow on their own, by their own color.
    glass.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vColor.rgb * 0.5;');
    };
    this.orbs = new InstancedMesh(orb(), glass, n);
    const light = { map: glowTexture(), transparent: true, blending: AdditiveBlending, depthWrite: false };
    this.glows = new InstancedMesh(new PlaneGeometry(1, 1), new MeshBasicMaterial(light), n);
    this.halos = new InstancedMesh(new PlaneGeometry(1, 1), new MeshBasicMaterial(light), n);
    this.glows.renderOrder = 6;
    this.halos.renderOrder = 2;
    this.marks = HEX.map((_, color) => {
      const own = spots.filter((s) => s.color === color).map((s) => s.id);
      const mesh = new InstancedMesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ map: symbolTexture(color), transparent: true, depthWrite: false }), Math.max(1, own.length));
      mesh.count = own.length;
      mesh.renderOrder = 7;
      return { mesh, spots: own };
    });
    this.links = spots.flatMap((s) => s.neighbors.filter((n) => n > s.id).map((n): [number, number] => [s.id, n]));
    this.links.push(...this.level.town.lampNeighbors.map((n): [number, number] => [n, -1]));
    // The wires show through roofs and trees, so no link is ever hidden.
    const wire = new MeshBasicMaterial({ transparent: true, opacity: 0.92, depthTest: false, depthWrite: false });
    this.wires = new InstancedMesh(new CylinderGeometry(0.045, 0.045, 1, 6), wire, Math.max(1, this.links.length));
    this.wires.renderOrder = 5;
    this.casings = new InstancedMesh(this.wires.geometry.clone(), new MeshBasicMaterial({ color: '#3a2416', transparent: true, opacity: 0.8, depthTest: false, depthWrite: false }), this.wires.count);
    this.casings.renderOrder = 4;
    this.sparks = new InstancedMesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ map: glowTexture(), color: '#ffdf8a', transparent: true, blending: AdditiveBlending, depthTest: false, depthWrite: false }), this.wires.count);
    this.sparks.renderOrder = 6;
    this.buildHeart();
    for (const mesh of [this.casings, this.wires, this.sparks, this.orbs, this.glows, this.halos, ...this.marks.map((m) => m.mesh)]) {
      mesh.frustumCulled = false;
      this.root.add(mesh);
    }
  }

  private dispose(): void {
    const shared = new Set<unknown>(Object.values(this.models).flatMap((m) => [m.geometry, m.material]));
    const drop = (group: Group): void => {
      for (const child of [...group.children]) {
        if (child === this.built) continue;
        child.traverse((o) => {
          if (!(o instanceof Mesh)) return;
          if (!shared.has(o.geometry)) o.geometry.dispose();
          for (const m of [o.material].flat() as MeshStandardMaterial[]) {
            if (shared.has(m)) continue;
            const sharedMap = [...shared].some((s) => s instanceof MeshStandardMaterial && s.map === m.map) || m.map === WOOD();
            if (!sharedMap) m.map?.dispose();
            if (m === this.water) m.normalMap?.dispose();
            m.dispose();
          }
          if (o instanceof InstancedMesh) o.dispose();
        });
        group.remove(child);
      }
    };
    drop(this.built);
    drop(this.root);
  }
}

const CELL_WIDE = 2.4;

/** The smallest gap between two lanterns as the player sees them, in village units. */
function closest(level: Level): number {
  const at = level.town.spots.map(onScreen);
  let gap = 9;
  at.forEach((a, i) => {
    for (let j = 0; j < i; j++) gap = Math.min(gap, Math.hypot(a[0] - at[j][0], a[1] - at[j][1]));
  });
  return gap;
}

/** Draws many copies of the same thing at once, which is much faster than one by one. */
class Copies {
  private places = new Map<Object3D, Matrix4[]>();

  add(thing: Object3D, x: number, y: number, z: number, turn: number, size: number): void {
    const place = new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromAxisAngle(UP, turn), new Vector3(size, size, size));
    const places = this.places.get(thing);
    if (places) places.push(place);
    else this.places.set(thing, [place]);
  }

  build(into: Group): void {
    const all = new Matrix4();
    for (const [thing, places] of this.places) {
      thing.updateMatrixWorld(true);
      thing.traverse((part) => {
        if (!(part instanceof Mesh)) return;
        const many = new InstancedMesh(part.geometry, part.material, places.length);
        places.forEach((place, i) => many.setMatrixAt(i, all.multiplyMatrices(place, part.matrixWorld)));
        many.castShadow = part.castShadow;
        many.receiveShadow = part.receiveShadow;
        many.frustumCulled = false;
        into.add(many);
      });
    }
  }
}

/** A glass lantern with a little metal cap, as one shape. */
function orb(): SphereGeometry {
  const g = new SphereGeometry(ORB, 20, 16);
  const position = g.getAttribute('position') as BufferAttribute;
  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i) / ORB;
    const pinch = y > 0.8 ? 0.78 : y < -0.86 ? 0.85 : 1;
    position.setXYZ(i, position.getX(i) * pinch, position.getY(i) * 0.96 + (y > 0.97 ? 0.05 : 0), position.getZ(i) * pinch);
  }
  g.computeVertexNormals();
  return g;
}

function pine(season: Season, size: number): Group {
  const tree = new Group();
  const bark = new Mesh(new CylinderGeometry(0.1, 0.14, 0.5, 10), new MeshStandardMaterial({ color: '#6b4630', roughness: 1 }));
  bark.position.y = 0.25;
  const needles = new MeshStandardMaterial({ color: season === 'winter' ? '#7fa7a0' : '#3f7d4d', roughness: 0.95 });
  const snow = new MeshStandardMaterial({ color: '#f4faff', roughness: 0.9 });
  tree.add(bark);
  [0.72, 0.58, 0.42].forEach((r, i) => {
    const g = new ConeGeometry(r, 0.85, 18, 4);
    const position = g.getAttribute('position') as BufferAttribute;
    for (let k = 0; k < position.count; k++) {
      // Drooping scallops, like the leaves of the other trees.
      const angle = Math.atan2(position.getZ(k), position.getX(k));
      const low = 0.5 - position.getY(k) / 0.85;
      position.setY(k, position.getY(k) - Math.abs(Math.sin(angle * 4.5 + i)) * 0.12 * low);
    }
    g.computeVertexNormals();
    const layer = new Mesh(g, needles);
    layer.position.y = 0.8 + i * 0.48;
    tree.add(layer);
    if (season === 'winter') {
      const cap = new Mesh(new ConeGeometry(r * 0.62, 0.5, 18), snow);
      cap.position.y = 1.02 + i * 0.48;
      tree.add(cap);
    }
  });
  tree.traverse((o) => {
    o.castShadow = o.receiveShadow = true;
  });
  tree.scale.setScalar(size * 1.05);
  return tree;
}

/** The four cut sides of the ground, from the edge of the grass down to the tray, in bands of soil. */
function soilEdge(land: BufferAttribute, n: number, deep: number): BufferGeometry {
  const points: number[] = [];
  const shades: number[] = [];
  const index: number[] = [];
  const bands: [number, string][] = [[0, '#6f9a3c'], [0.1, '#5f8433'], [0.11, '#7a5230'], [0.45, '#684326'], [1, '#4d301b']];
  const shade = new Color();
  const sides = [(i: number) => i, (i: number) => (n - 1) * n + i, (i: number) => i * n, (i: number) => i * n + n - 1];
  for (const side of sides) {
    const first = points.length / 3;
    for (let i = 0; i < n; i++) {
      const v = side(i);
      const top = land.getY(v) + 0.05;
      for (const [down, color] of bands) {
        const wave = down > 0.2 ? Math.sin(i * 0.31 + down * 9) * 0.05 * deep : 0;
        points.push(land.getX(v), down === 1 ? -deep : top - down * deep + wave, land.getZ(v));
        shade.set(color);
        shades.push(shade.r, shade.g, shade.b);
      }
      if (i === 0) continue;
      for (let b = 0; b < bands.length - 1; b++) {
        const here = first + i * bands.length + b;
        const back = here - bands.length;
        index.push(back, here, back + 1, here, here + 1, back + 1);
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(points), 3));
  g.setAttribute('color', new BufferAttribute(new Float32Array(shades), 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** A normal map of soft ripples. */
function ripple(): CanvasRenderingContext2D {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const image = g.createImageData(128, 128);
  const wave = (x: number, y: number): number =>
    Math.sin(((x * 3 + y) / 128) * Math.PI * 2) + Math.sin(((x - y * 4) / 128) * Math.PI * 2) * 0.7 + Math.sin(((x * 5 + y * 6) / 128) * Math.PI * 2) * 0.4;
  for (let y = 0; y < 128; y++) {
    for (let x = 0; x < 128; x++) {
      const i = (y * 128 + x) * 4;
      image.data[i] = 128 + (wave(x - 1, y) - wave(x + 1, y)) * 190;
      image.data[i + 1] = 128 + (wave(x, y - 1) - wave(x, y + 1)) * 190;
      image.data[i + 2] = 255;
      image.data[i + 3] = 255;
    }
  }
  g.putImageData(image, 0, 0);
  return g;
}
