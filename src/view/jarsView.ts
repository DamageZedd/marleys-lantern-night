import {
  AdditiveBlending,
  BufferAttribute,
  Color,
  Group,
  Mesh,
  MeshBasicMaterial,

  PlaneGeometry,
  Scene,
  Sprite,
  SpriteMaterial,
  Texture,
  Vector3,
} from 'three';
import type { Jar } from '../game/types.ts';
import type { Art } from './layers.ts';
import { at } from './stage.ts';
import { bubbleTexture, countTexture, glowTexture, HEX } from './symbols.ts';

export const JAR_X = [285, 724, 1163];
/** The bottom of the jars. */
export const JAR_Y = 2835;
export const JAR_WIDTH = 270;

const Z = 7;
const NEAR = (60 - Z) / 60;
const W = (JAR_WIDTH / 100) * NEAR;
const H = W * (540 / 300);
const TIP_MS = 350;
const GONE_MS = 720;
const ARRIVE_MS = 280;
const BUBBLE = { dx: 188, dy: -330 };

interface JarModel {
  root: Group;
  bugs: Sprite[];
  tag: Sprite;
  own: { dispose(): void }[];
}

/** The three jars on the table. Each one tips the moment it is tapped. */
export class JarsView {
  /** Invisible boxes to tap, one per column. */
  readonly hitBoxes: Mesh[];
  private scene: Scene;
  private jar: Art;
  private bugMaps: Texture[];
  private columns: Jar[][] = [[], [], []];
  private front: (JarModel | null)[] = [null, null, null];
  private tipping: { model: JarModel; age: number }[] = [];
  private arriving = [1, 1, 1];
  private bubbles: { root: Group; bug: Sprite; tag: Sprite; y: number }[];
  private glass: PlaneGeometry;
  private glow = glowTexture();
  private time = 0;

  constructor(scene: Scene, jar: Art, bugMaps: Texture[]) {
    this.scene = scene;
    this.jar = jar;
    this.bugMaps = bugMaps;
    this.glass = roundFront();
    const bubble = bubbleTexture();
    this.hitBoxes = JAR_X.map((x) => {
      const box = new Mesh(new PlaneGeometry(4.2 * NEAR, 5.6 * NEAR), new MeshBasicMaterial());
      at(x, JAR_Y - 225, Z + 1, box.position);
      box.visible = false;
      scene.add(box);
      return box;
    });
    this.bubbles = JAR_X.map((x) => {
      const root = new Group();
      at(x + BUBBLE.dx, JAR_Y + BUBBLE.dy, Z, root.position);
      const skin = flat(bubble, 1.12 * NEAR, 1.12 * NEAR, 44);
      const bug = flat(bugMaps[0], 0.66 * NEAR, 0.63 * NEAR, 43);
      bug.position.y = 0.12;
      const tag = flat(null, 0.8 * NEAR, 0.4 * NEAR, 45);
      tag.position.y = 0.66;
      root.add(skin, bug, tag);
      scene.add(root);
      return { root, bug, tag, y: root.position.y };
    });
  }

  /** Where fireflies leave a tipped jar. */
  mouth(column: number, target: Vector3): Vector3 {
    return at(JAR_X[column] + 120, JAR_Y - 210, Z + 1, target);
  }

  setColumns(columns: Jar[][]): void {
    for (const { model } of this.tipping) this.discard(model);
    this.tipping = [];
    this.columns = columns.map((c) => [...c]);
    this.columns.forEach((_, i) => {
      const old = this.front[i];
      if (old) this.discard(old);
      this.front[i] = this.make(this.columns[i][0]);
      this.arriving[i] = 0;
      this.showNext(i);
    });
    this.update(0);
  }

  tip(column: number): void {
    const model = this.front[column];
    if (!model) return;
    this.tipping.push({ model, age: 0 });
    this.columns[column].shift();
    this.front[column] = this.make(this.columns[column][0]);
    this.arriving[column] = 0;
    this.showNext(column);
    this.update(0);
  }

  update(dtMs: number): void {
    this.time += dtMs;
    this.front.forEach((model, i) => {
      if (!model) return;
      this.arriving[i] = Math.min(1, this.arriving[i] + dtMs / ARRIVE_MS);
      const t = this.arriving[i];
      const back = 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2;
      at(JAR_X[i], JAR_Y - (1 - t) * 60, Z, model.root.position);
      model.root.scale.setScalar(Math.max(0.01, 0.35 + 0.65 * back));
      this.buzz(model, i);
      const bubble = this.bubbles[i];
      bubble.root.position.y = bubble.y + Math.sin(this.time / 700 + i) * 0.05;
    });
    for (const tip of this.tipping) {
      tip.age += dtMs;
      const fall = Math.min(1, tip.age / TIP_MS) ** 2;
      const fade = Math.max(0, (tip.age - TIP_MS) / (GONE_MS - TIP_MS));
      const { root, tag, bugs } = tip.model;
      root.rotation.z = -fall * 1.45;
      root.scale.setScalar(Math.max(0.01, 1 - fade * 0.35));
      tag.visible = false;
      bugs.forEach((b) => (b.visible = fall < 0.85));
      root.traverse((o) => {
        if (o instanceof Mesh) (o.material as MeshBasicMaterial).opacity = 1 - fade;
      });
    }
    this.tipping = this.tipping.filter((tip) => {
      if (tip.age < GONE_MS) return true;
      this.discard(tip.model);
      return false;
    });
  }

  private showNext(column: number): void {
    const next = this.columns[column][1];
    const { root, bug, tag } = this.bubbles[column];
    root.visible = next !== undefined;
    if (!next) return;
    bug.material.map = this.bugMaps[next.color];
    bug.material.needsUpdate = true;
    tag.material.map?.dispose();
    tag.material.map = countTexture(next.color, next.count);
    tag.material.needsUpdate = true;
  }

  private buzz(model: JarModel, seed: number): void {
    model.bugs.forEach((bug, i) => {
      const a = this.time / 900 + i * 2.4 + seed * 1.7;
      bug.position.set(Math.sin(a) * W * 0.25, H * (0.35 + 0.17 * Math.sin(a * 1.37 + i * 1.9)), 0.1);
      const face = Math.cos(a) > 0 ? -1 : 1;
      bug.scale.x = Math.abs(bug.scale.x) * face;
    });
  }

  private make(jar: Jar | undefined): JarModel | null {
    if (!jar) return null;
    const root = new Group();
    const color = new Color(HEX[jar.color]);
    const own: { dispose(): void }[] = [];

    const shine = flat(this.glow, W * 1.5, H * 1.05, 40, color);
    shine.material.blending = AdditiveBlending;
    shine.material.opacity = 0.62;
    shine.position.y = H * 0.36;
    const pool = flat(this.glow, W * 1.7, W * 0.7, 39, color);
    pool.material.blending = AdditiveBlending;
    pool.material.opacity = 0.7;
    pool.position.y = 0;
    const bugs = Array.from({ length: Math.min(6, jar.count) }, (_, i) => {
      const size = (i % 2 ? 0.72 : 0.92) * NEAR;
      return flat(this.bugMaps[jar.color], size, size * 0.96, 41);
    });
    const look = new MeshBasicMaterial({
      map: this.jar.texture,
      color: new Color('#ffffff').lerp(color, 0.28),
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    const glass = new Mesh(this.glass, look);
    glass.renderOrder = 42;
    const tagMap = countTexture(jar.color, jar.count);
    const tag = flat(tagMap, 1.5 * NEAR, 0.75 * NEAR, 43);
    tag.position.set(0, 0.34, 0.6);
    root.add(pool, shine, ...bugs, glass, tag);
    own.push(look, tagMap, tag.material, shine.material, pool.material, ...bugs.map((b) => b.material));
    this.scene.add(root);
    return { root, bugs, tag, own };
  }

  private discard(model: JarModel): void {
    this.scene.remove(model.root);
    for (const o of model.own) o.dispose();
  }
}

function flat(map: Texture | null, width: number, height: number, order: number, color?: Color): Sprite {
  const sprite = new Sprite(new SpriteMaterial({ map, color: color ?? 0xffffff, depthTest: false, depthWrite: false, transparent: true }));
  sprite.scale.set(width, height, 1);
  sprite.renderOrder = order;
  return sprite;
}

/** The rounded front of a jar. Its origin is the middle of the base. */
function roundFront(): PlaneGeometry {
  const geometry = new PlaneGeometry(W, H, 24, 2);
  geometry.translate(0, H / 2, 0);
  const position = geometry.getAttribute('position') as BufferAttribute;
  for (let i = 0; i < position.count; i++) {
    const k = position.getX(i) / (W / 2);
    position.setZ(i, Math.sqrt(Math.max(0, 1 - k * k)) * W * 0.4);
  }
  return geometry;
}

