import {
  AdditiveBlending,
  Color,
  CylinderGeometry,
  Group,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Quaternion,
  RingGeometry,
  Scene,
  Sprite,
  SpriteMaterial,
  Vector2,
  Vector3,
} from 'three';
import type { Jar } from '../game/types.ts';
import { copy } from './models.ts';
import type { Models } from './models.ts';
import { canvas, toTexture } from './paint.ts';
import { countTexture, glowTexture, HEX } from './symbols.ts';

/** A little left of the middle, which leaves room for the small jars on the right. */
export const JAR_X = [-3.85, -0.7, 2.45];
export const JAR_Z = 9.1;
const HEIGHT = 2.35;
const TIP_MS = 350;
const GONE_MS = 760;
const ARRIVE_MS = 330;
/** A thrown cork is back on its jar after this long. Marley needs longer to knock a jar over. */
const CORK_MS = 420;
/** Where the jars that come next stand: the first one near the front, the one after it farther back and smaller. */
const QUEUE = [
  { dx: 1.52, dz: 0.95, scale: 0.5, label: 1.2 },
  { dx: 1.52, dz: -1.05, scale: 0.4, label: 1.12 },
];
/** How wide the label of a front jar is. Labels of small jars shrink less than the jars, so they stay readable. */
const LABEL = 1.9;
const PROFILE = [[0, 0], [0.72, 0], [0.86, 0.06], [0.92, 0.2], [0.92, 1.35], [0.86, 1.55], [0.66, 1.72], [0.6, 1.8], [0.6, 1.92], [0.7, 1.95], [0.7, 2.04], [0.62, 2.07], [0.55, 2.05]];

interface JarModel {
  root: Group;
  bugs: Mesh[];
  tag: Sprite;
  ring: Mesh<RingGeometry, MeshBasicMaterial>;
  own: { dispose(): void }[];
}

/** Three glass jars on the table. The next two jars of each column stand beside it, smaller. */
export class JarsView {
  readonly hitBoxes: Mesh[];
  private scene: Scene;
  private models: Models;
  private columns: Jar[][] = [[], [], []];
  private front: (JarModel | null)[] = [null, null, null];
  /** For each place in the queue, the jar of every column. */
  private queue: (JarModel | null)[][] = QUEUE.map(() => [null, null, null]);
  private tipping: { model: JarModel; age: number }[] = [];
  /** Jars that will be knocked over once Marley gets there. */
  private coming: { column: number; wait: number }[] = [];
  private arriving = [1, 1, 1];
  private useful = [false, false, false];
  private help = 0;
  private held: number | null = null;
  private time = 0;
  /** Jars shrink a little less than the room, so they stay easy to tap. */
  private size = 1;
  private glass = new LatheGeometry(PROFILE.map(([r, y]) => new Vector2(r, y)), 36);
  private corkShape = new CylinderGeometry(0.58, 0.5, 0.46, 24);
  private corkLook: MeshStandardMaterial;
  private glow = glowTexture();
  /** The cork Marley ran off with. It is inside a group, so hiding the table never shows it by mistake. */
  private loose: Mesh;
  private stolen: JarModel | null = null;
  /** The cork flying back to its jar. */
  private flight: { from: Vector3; age: number } | null = null;
  private lidAt = new Vector3();
  /** The cork sits on its jar again. */
  onCorkBack: () => void = () => {};

  constructor(scene: Scene, models: Models) {
    this.scene = scene;
    this.models = models;
    this.corkLook = new MeshStandardMaterial({ map: toTexture(cork()), roughness: 0.95 });
    this.loose = new Mesh(this.corkShape, this.corkLook);
    this.loose.castShadow = true;
    this.loose.visible = false;
    scene.add(new Group().add(this.loose));
    this.hitBoxes = JAR_X.map((x) => {
      const box = new Mesh(new CylinderGeometry(1.55, 1.55, 3.4, 10), new MeshBasicMaterial());
      box.position.set(x, 1.3, JAR_Z);
      box.visible = false;
      scene.add(box);
      return box;
    });
  }

  /** Where fireflies leave a tipped jar. */
  mouth(column: number, target: Vector3): Vector3 {
    return target.set(JAR_X[column] + 1.5, 0.9, JAR_Z - 0.2);
  }

  /** The top of a jar, for the pointing hand. */
  top(column: number, target: Vector3): Vector3 {
    return target.set(JAR_X[column], 1.5, JAR_Z);
  }

  hasJar(column: number): boolean {
    return this.front[column] !== null && this.arriving[column] === 1;
  }

  /** Marley pulls the cork off the front jar of a column. */
  takeCork(column: number): void {
    const model = this.front[column];
    if (!model || this.stolen) return;
    this.stolen = model;
    model.root.children[0].visible = false;
    model.root.children[0].getWorldPosition(this.loose.position);
    this.loose.scale.setScalar(this.size * 0.85);
    this.loose.visible = true;
  }

  /** The stolen cork goes where Marley's teeth are. */
  carryCork(at: Vector3, turn: Quaternion): void {
    if (!this.stolen || this.flight) return;
    this.loose.position.copy(at);
    this.loose.quaternion.copy(turn);
    this.loose.scale.setScalar(this.size * 0.55);
  }

  throwCorkBack(): void {
    if (this.stolen && !this.flight) this.flight = { from: this.loose.position.clone(), age: 0 };
  }

  private forgetCork(): void {
    this.stolen = this.flight = null;
    this.loose.visible = false;
  }

  private flyCork(dtMs: number): void {
    const { flight, stolen, loose } = this;
    if (!flight || !stolen) return;
    flight.age += dtMs;
    const t = Math.min(1, flight.age / CORK_MS);
    const lid = stolen.root.children[0];
    lid.getWorldPosition(this.lidAt);
    loose.position.lerpVectors(flight.from, this.lidAt, t);
    loose.position.y += Math.sin(t * Math.PI) * 2.2;
    loose.rotation.set(t * Math.PI * 4, 0, 0);
    loose.scale.setScalar(this.size * (0.55 + 0.45 * t));
    if (t < 1) return;
    lid.visible = true;
    this.forgetCork();
    this.onCorkBack();
  }

  /** How strongly useful jars stand out, from 0 to 1. */
  setHelp(help: number): void {
    this.help = help;
  }

  /** Jars with somewhere to go bounce and glow once the player needs help. The others rest. */
  setUseful(useful: boolean[]): void {
    this.useful = useful;
  }

  setSize(size: number): void {
    this.size = (1 + size) / 2;
  }

  setHeld(column: number | null): void {
    this.held = column;
  }

  setColumns(columns: Jar[][]): void {
    this.forgetCork();
    for (const { model } of this.tipping) this.discard(model);
    this.tipping = [];
    this.coming = [];
    this.columns = columns.map((c) => [...c]);
    for (let i = 0; i < 3; i++) {
      for (const model of [this.front[i], ...this.queue.map((q) => q[i])]) if (model) this.discard(model);
      this.front[i] = this.make(this.columns[i][0]);
      this.queue.forEach((q, k) => (q[i] = this.make(this.columns[i][k + 1])));
      this.arriving[i] = -i * 0.25;
    }
    this.update(0);
  }

  /** Knocks over the front jar of a column after `wait` milliseconds. */
  tip(column: number, wait = 0): void {
    if (wait > 0) this.coming.push({ column, wait });
    else this.fall(column);
  }

  private fall(column: number): void {
    const model = this.front[column];
    if (!model) return;
    if (model === this.stolen) this.forgetCork();
    this.tipping.push({ model, age: 0 });
    this.columns[column].shift();
    this.front[column] = this.queue[0][column];
    this.queue.forEach((q, k) => (q[column] = this.queue[k + 1]?.[column] ?? this.make(this.columns[column][k + 1])));
    this.arriving[column] = 0;
  }

  update(dtMs: number): void {
    this.time += dtMs;
    for (const c of this.coming) c.wait -= dtMs;
    for (const c of this.coming.filter((c) => c.wait <= 0)) this.fall(c.column);
    this.coming = this.coming.filter((c) => c.wait > 0);
    for (let i = 0; i < 3; i++) {
      this.arriving[i] = Math.min(1, this.arriving[i] + dtMs / ARRIVE_MS);
      const t = Math.max(0, this.arriving[i]);
      const s = t - 1;
      const ease = 1 + 2.2 * s * s * s + 1.2 * s * s;
      const front = this.front[i];
      if (front) {
        const live = this.useful[i] ? this.help : 0;
        const hop = live * Math.max(0, Math.sin(this.time / 260 - i * 0.7)) ** 3 * 0.16;
        const press = this.held === i ? 0.93 : 1;
        const from = QUEUE[0];
        const size = this.size * (from.scale + (1 - from.scale) * ease);
        front.root.position.set(JAR_X[i] + (1 - ease) * from.dx, hop + (1 - ease) * 0.5, JAR_Z + (1 - ease) * from.dz);
        front.root.scale.set(size * (2 - press), size * press, size * (2 - press));
        this.label(front, from.label + (LABEL - from.label) * ease);
        front.ring.visible = t === 1;
        front.ring.material.opacity = live * (0.45 + 0.4 * Math.sin(this.time / 260 - i * 0.7));
        this.buzz(front, i);
      }
      QUEUE.forEach((place, k) => {
        const jar = this.queue[k][i];
        if (!jar) return;
        // Each jar slides up from the place behind it; the last one grows out of nothing.
        const from = QUEUE[k + 1] ?? { ...place, scale: 0.01, label: 0.02 };
        jar.root.position.set(JAR_X[i] + from.dx + (place.dx - from.dx) * t, 0.02, JAR_Z + from.dz + (place.dz - from.dz) * t);
        jar.root.scale.setScalar(this.size * (from.scale + (place.scale - from.scale) * t));
        this.label(jar, from.label + (place.label - from.label) * t);
        jar.ring.visible = false;
        this.buzz(jar, i + 3 * (k + 1));
      });
    }
    this.flyCork(dtMs);
    for (const tip of this.tipping) {
      tip.age += dtMs;
      const fall = Math.min(1, Math.max(0, tip.age - 120) / (TIP_MS - 120)) ** 2;
      const fade = Math.max(0, (tip.age - TIP_MS - 120) / (GONE_MS - TIP_MS - 120));
      const { root, tag, bugs, ring } = tip.model;
      ring.visible = tag.visible = false;
      root.rotation.z = -fall * 1.5;
      root.position.x += (dtMs / 1000) * fall * 1.4;
      root.position.y = fall * 0.8 + Math.sin(fall * Math.PI) * 0.35;
      root.scale.setScalar(this.size * Math.max(0.01, 1 - fade));
      const lid = root.children[0];
      lid.position.set(-fall * 0.5, 2.12 + fall * 1.5, 0);
      lid.rotation.z = fall * 2.5;
      bugs.forEach((b) => (b.visible = fall < 0.8));
    }
    this.tipping = this.tipping.filter((tip) => {
      if (tip.age < GONE_MS) return true;
      this.discard(tip.model);
      return false;
    });
  }

  /** Gives the label this width, whatever size the jar has. */
  private label(jar: JarModel, width: number): void {
    const w = (width * this.size) / jar.root.scale.y;
    jar.tag.scale.set(w, w / 2, 1);
  }

  private buzz(model: JarModel, seed: number): void {
    model.bugs.forEach((bug, i) => {
      const a = this.time / 850 + i * 2.4 + seed * 1.7;
      bug.position.set(Math.sin(a) * 0.45, 0.62 + 0.42 * Math.sin(a * 1.37 + i * 1.9) + 0.1, Math.cos(a) * 0.38);
      bug.rotation.y = a + Math.PI / 2 + Math.PI;
    });
  }

  private make(jar: Jar | undefined): JarModel | null {
    if (!jar) return null;
    const root = new Group();
    const color = new Color(HEX[jar.color]);
    const own: { dispose(): void }[] = [];
    const lid = new Mesh(this.corkShape, this.corkLook);
    lid.position.y = 2.12;
    lid.castShadow = true;

    const glassLook = new MeshPhysicalMaterial({
      color: new Color('#ffffff').lerp(color, 0.45),
      roughness: 0.05,
      transparent: true,
      opacity: 0.3,
      envMapIntensity: 3.4,
      clearcoat: 1,
      depthWrite: false,
      side: 2,
    });
    // Glass is clearest face on and brightest at its edges.
    glassLook.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `float rim = pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 2.4);
         diffuseColor.a = clamp(0.16 + rim * 0.85 + dot(reflectedLight.directSpecular, vec3(0.6)), 0.0, 1.0);
         outgoingLight += rim * diffuseColor.rgb * 0.5;
         #include <opaque_fragment>`,
      );
    };
    const glass = new Mesh(this.glass, glassLook);
    glass.renderOrder = 9;
    glass.castShadow = true;

    const tint = (opacity: number): SpriteMaterial => new SpriteMaterial({ map: this.glow, color, blending: AdditiveBlending, transparent: true, opacity, depthWrite: false });
    const shine = new Sprite(tint(0.8));
    shine.scale.set(3.1, 3.2, 1);
    shine.position.y = 0.85;
    shine.renderOrder = 8;

    const look = this.models.bug_far.material.clone();
    look.color.copy(color).lerp(new Color('#ffffff'), 0.35);
    look.emissive = color.clone();
    look.emissiveMap = look.map;
    look.emissiveIntensity = 1.5;
    const bugs = Array.from({ length: jar.count }, () => {
      const bug = copy(this.models.bug_far, 0.4);
      bug.material = look;
      bug.castShadow = false;
      root.add(bug);
      return bug;
    });

    const tagMap = countTexture(jar.color, jar.count);
    const tag = new Sprite(new SpriteMaterial({ map: tagMap, depthTest: false }));
    tag.scale.set(LABEL, LABEL / 2, 1);
    tag.position.set(0, 0.35, 1.05);
    tag.renderOrder = 12;

    const ring = new Mesh(new RingGeometry(1.02, 1.3, 40).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: '#fff0b8', transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false }));
    ring.position.y = 0.03;
    const pool = new Mesh(new PlaneGeometry(4.2, 4.2).rotateX(-Math.PI / 2), new MeshBasicMaterial({ map: this.glow, color, transparent: true, opacity: 0.5, blending: AdditiveBlending, depthWrite: false }));
    pool.position.y = 0.02;

    root.add(lid, glass, shine, tag, ring, pool);
    // The lid comes first, so it can pop off when the jar tips.
    root.children.unshift(root.children.splice(root.children.indexOf(lid), 1)[0]);
    own.push(glassLook, shine.material, look, tagMap, tag.material, ring.geometry, ring.material, pool.geometry, pool.material);
    root.scale.setScalar(HEIGHT / 2.35);
    this.scene.add(root);
    return { root, bugs, tag, ring, own };
  }

  private discard(model: JarModel): void {
    this.scene.remove(model.root);
    for (const o of model.own) o.dispose();
  }
}

function cork(): CanvasRenderingContext2D {
  const g = canvas(256);
  g.fillStyle = '#c79358';
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 900; i++) {
    const x = (i * 97) % 256;
    const y = (i * 61 + ((i * i) % 37)) % 256;
    g.globalAlpha = 0.18 + (i % 5) * 0.09;
    g.fillStyle = i % 3 === 0 ? '#7a4a22' : i % 3 === 1 ? '#e2b57c' : '#a06c38';
    g.beginPath();
    g.ellipse(x, y, 1 + (i % 4), 1 + (i % 3) * 0.7, i, 0, 7);
    g.fill();
  }
  return g;
}
