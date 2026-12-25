import {
  AdditiveBlending,
  BoxGeometry,
  CylinderGeometry,
  Group,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  MeshPhongMaterial,
  Object3D,
  Scene,
  Sprite,
  SpriteMaterial,
  Vector2,
  Vector3,
} from 'three';
import type { Jar } from '../game/types.ts';
import { countTexture, glowTexture, HEX } from './symbols.ts';

export const JAR_X = [0.2, 2.05, 3.9];
export const JAR_HIT_WIDTH = 1.8;

const SILL_Y = -4.75;
const FRONT = { y: SILL_Y, z: 2.6, scale: 1 };
const BACK = { y: -3.2, z: 1.5, scale: 0.66 };
const TIP_MS = 350;
const GONE_MS = 700;
const SLIDE_MS = 220;
const FLIES_PER_JAR = 7;

const PROFILE = [
  [0, 0], [0.5, 0], [0.6, 0.08], [0.62, 0.3], [0.62, 0.95], [0.5, 1.15], [0.42, 1.22], [0.42, 1.36], [0.46, 1.38],
].map(([x, y]) => new Vector2(x, y));

interface JarModel {
  root: Group;
  cork: Mesh;
  tag: Sprite;
  flies: Sprite[];
}

/** The jars on the windowsill. It shows its own copy, so each jar tips the moment it is tapped. */
export class JarsView {
  /** Invisible boxes to tap, one per column. */
  readonly hitBoxes: Object3D[];
  private group = new Group();
  private columns: Jar[][] = [[], [], []];
  private front: (JarModel | null)[] = [null, null, null];
  private back: (JarModel | null)[] = [null, null, null];
  private tipping: { model: JarModel; age: number }[] = [];
  private slide = [1, 1, 1];
  private time = 0;
  private glass = new LatheGeometry(PROFILE, 24);
  private corkShape = new CylinderGeometry(0.4, 0.36, 0.24, 16);
  private corkLook = new MeshLambertMaterial({ color: '#b98a5a' });
  private glow = glowTexture();

  constructor(scene: Scene) {
    scene.add(this.group);
    const wood = new MeshLambertMaterial({ color: '#8a5a3c' });
    const sill = new Mesh(new BoxGeometry(13, 0.5, 3), wood);
    sill.position.set(0, SILL_Y - 0.25, 3);
    const shelf = new Mesh(new BoxGeometry(6, 0.16, 0.9), wood);
    shelf.position.set(2.05, BACK.y - 0.08, BACK.z);
    this.group.add(sill, shelf);

    this.hitBoxes = JAR_X.map((x) => {
      const box = new Mesh(new BoxGeometry(JAR_HIT_WIDTH, 2.9, 0.4), new MeshBasicMaterial());
      box.position.set(x, SILL_Y + 1.25, 3.3);
      box.visible = false;
      this.group.add(box);
      return box;
    });
  }

  /** Where fireflies leave a tipped jar. */
  mouth(column: number, target: Vector3): Vector3 {
    return target.set(JAR_X[column] + 0.7, SILL_Y + 0.6, FRONT.z + 0.3);
  }

  setColumns(columns: Jar[][]): void {
    for (const { model } of this.tipping) this.discard(model);
    this.tipping = [];
    this.columns = columns.map((c) => [...c]);
    this.columns.forEach((_, i) => {
      for (const model of [this.front[i], this.back[i]]) if (model) this.discard(model);
      this.front[i] = this.make(this.columns[i][0]);
      this.back[i] = this.make(this.columns[i][1]);
      this.slide[i] = 1;
    });
    this.update(0);
  }

  tip(column: number): void {
    const model = this.front[column];
    if (!model) return;
    this.tipping.push({ model, age: 0 });
    this.columns[column].shift();
    this.front[column] = this.back[column];
    this.back[column] = this.make(this.columns[column][1]);
    this.slide[column] = 0;
  }

  update(dtMs: number): void {
    this.time += dtMs;
    for (let i = 0; i < 3; i++) {
      this.slide[i] = Math.min(1, this.slide[i] + dtMs / SLIDE_MS);
      const t = 1 - (1 - this.slide[i]) ** 3;
      const front = this.front[i];
      if (front) {
        front.root.position.set(JAR_X[i], lerp(BACK.y, FRONT.y, t), lerp(BACK.z, FRONT.z, t));
        front.root.scale.setScalar(lerp(BACK.scale, FRONT.scale, t));
        this.buzz(front, i);
      }
      const back = this.back[i];
      if (back) {
        back.root.position.set(JAR_X[i], BACK.y, BACK.z);
        back.root.scale.setScalar(BACK.scale * t);
        this.buzz(back, i + 3);
      }
    }
    for (const tip of this.tipping) {
      tip.age += dtMs;
      const fall = Math.min(1, tip.age / TIP_MS) ** 2;
      const fade = Math.max(0, (tip.age - TIP_MS) / (GONE_MS - TIP_MS));
      const { root, cork, tag, flies } = tip.model;
      root.rotation.z = -fall * 1.5;
      root.position.y = SILL_Y + Math.sin(fall * Math.PI) * 0.3 + fall * 0.45;
      root.position.z = FRONT.z + 0.4 * fall;
      cork.position.y = 1.44 + fall * 1.4;
      cork.rotation.x = fall * 3;
      root.scale.setScalar(Math.max(0.001, 1 - fade));
      tag.visible = false;
      flies.forEach((f) => (f.visible = fall < 0.9));
    }
    this.tipping = this.tipping.filter((tip) => {
      if (tip.age < GONE_MS) return true;
      this.discard(tip.model);
      return false;
    });
  }

  private buzz(model: JarModel, seed: number): void {
    model.flies.forEach((fly, i) => {
      const a = this.time / 700 + i * 2.4 + seed;
      fly.position.set(Math.cos(a) * 0.33, 0.62 + Math.sin(a * 1.37 + i) * 0.4, Math.sin(a) * 0.3);
    });
  }

  private make(jar: Jar | undefined): JarModel | null {
    if (!jar) return null;
    const root = new Group();
    const color = HEX[jar.color];
    const glass = new Mesh(
      this.glass,
      new MeshPhongMaterial({
        color,
        emissive: color,
        emissiveIntensity: 0.28,
        transparent: true,
        opacity: 0.42,
        shininess: 120,
        depthWrite: false,
      }),
    );
    const cork = new Mesh(this.corkShape, this.corkLook);
    cork.position.y = 1.44;
    const flies = Array.from({ length: FLIES_PER_JAR }, () => {
      const fly = new Sprite(
        new SpriteMaterial({ map: this.glow, color, blending: AdditiveBlending, depthWrite: false, transparent: true }),
      );
      fly.scale.setScalar(0.55);
      return fly;
    });
    const tag = new Sprite(new SpriteMaterial({ map: countTexture(jar.color, jar.count), depthTest: false }));
    tag.scale.set(1.2, 0.6, 1);
    tag.position.set(0, 0.5, 0.7);
    tag.renderOrder = 5;
    root.add(glass, cork, ...flies, tag);
    this.group.add(root);
    return { root, cork, tag, flies };
  }

  private discard(model: JarModel): void {
    this.group.remove(model.root);
    model.root.traverse((o) => {
      if (o instanceof Sprite) o.material.dispose();
      else if (o instanceof Mesh && o.material !== this.corkLook) o.material.dispose();
    });
    model.tag.material.map?.dispose();
  }
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}
