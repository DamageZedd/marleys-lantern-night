import { Mesh, MeshBasicMaterial, PlaneGeometry, Scene, Vector3 } from 'three';
import { layer } from './layers.ts';
import type { Art, ArtName, Placement } from './layers.ts';
import { at } from './stage.ts';
import type { Stage } from './stage.ts';

export type Mood = 'idle' | 'knock' | 'worried' | 'wow' | 'pet' | 'yawn' | 'happy';

export const KNOCK_MS = 350;
/** Moods that end by themselves. */
const LASTS: Partial<Record<Mood, number>> = { knock: KNOCK_MS, wow: 1500, pet: 1200 };
const HOLDS: Mood[] = ['yawn', 'happy'];

/** Decides the next mood. `rest` is the mood to fall back to: idle, or worried while the tail is full. */
export function nextMood(current: Mood, elapsedMs: number, rest: 'idle' | 'worried', request: Mood | null): Mood {
  if (request) return request;
  if (HOLDS.includes(current)) return current;
  const lasts = LASTS[current];
  if (lasts !== undefined && elapsedMs < lasts) return current;
  return rest;
}

type Pose = [ArtName, number, number, number];

const KAITLYN: Record<Mood, Pose> = {
  idle: ['kaitlyn_idle', -85, 768, 1.04],
  knock: ['kaitlyn_idle', -85, 768, 1.04],
  worried: ['kaitlyn_worried', -85, 780, 1.05],
  wow: ['kaitlyn_wow', -70, 775, 1.2],
  pet: ['kaitlyn_soft', -10, 780, 1.12],
  yawn: ['kaitlyn_soft', -10, 780, 1.12],
  happy: ['kaitlyn_clap', 10, 815, 1.3],
};
const MARLEY: Record<Mood, Pose> = {
  idle: ['marley_idle', 880, 1095, 1.12],
  knock: ['marley_wow', 850, 1200, 1.15],
  worried: ['marley_worried', 655, 1010, 0.87],
  wow: ['marley_wow', 850, 1200, 1.15],
  pet: ['marley_happy', 900, 1070, 1.15],
  yawn: ['marley_yawn', 745, 1345, 1.3],
  happy: ['marley_happy', 900, 1070, 1.15],
};

const FADE_MS = 130;

/** One character, with a painted 3D surface for each mood. */
class Actor {
  private poses = new Map<ArtName, { mesh: Mesh<PlaneGeometry, MeshBasicMaterial>; home: Vector3; shown: number }>();
  private moods: Record<Mood, Pose>;
  private order: number;
  private pop = 1;
  private showing: ArtName | null = null;

  constructor(scene: Scene, art: Record<ArtName, Art>, moods: Record<Mood, Pose>, depth: Pick<Placement, 'z' | 'relief' | 'order'>) {
    this.moods = moods;
    this.order = depth.order;
    for (const [name, x, y, scale] of Object.values(moods)) {
      if (this.poses.has(name)) continue;
      const mesh = layer(art[name], { x, y, scale, ...depth }) as Mesh<PlaneGeometry, MeshBasicMaterial>;
      mesh.visible = false;
      scene.add(mesh);
      this.poses.set(name, { mesh, home: mesh.position.clone(), shown: 0 });
    }
  }

  update(dt: number, time: number, mood: Mood, light: number, leap: Vector3 | null): void {
    const [name] = this.moods[mood];
    if (name !== this.showing) {
      this.showing = name;
      this.pop = 0;
    }
    this.pop = Math.min(1, this.pop + dt / 300);
    const bounce = Math.sin(this.pop * Math.PI) * 0.022;
    for (const [key, pose] of this.poses) {
      const want = key === name ? 1 : 0;
      pose.shown += Math.sign(want - pose.shown) * Math.min(Math.abs(want - pose.shown), dt / FADE_MS);
      const { mesh, home, shown } = pose;
      mesh.visible = shown > 0;
      // The old picture stays solid underneath until the new one has faded in.
      mesh.material.opacity = want ? shown : Math.min(1, shown * 2);
      mesh.renderOrder = (leap && want ? 60 : this.order) + (want ? 0.5 : 0);
      mesh.material.color.setRGB(0.7 + 0.32 * light, 0.72 + 0.28 * light, 0.9 + 0.08 * light);
      mesh.position.copy(home);
      if (leap && want) mesh.position.add(leap);
      const breath = Math.sin(time / 900 + this.order) * 0.004;
      mesh.scale.set(1 - bounce * 0.5, 1 + breath + bounce, 1);
    }
  }
}

/** Kaitlyn and Marley at the table. */
export class Cast {
  private mood: Mood = 'idle';
  private elapsed = 0;
  private rest: 'idle' | 'worried' = 'idle';
  private request: Mood | null = null;
  private column = 0;
  private time = 0;
  private light = 0;
  private marley: Actor;
  private kaitlyn: Actor;
  private leap = new Vector3();

  constructor(stage: Stage, art: Record<ArtName, Art>) {
    this.kaitlyn = new Actor(stage.scene, art, KAITLYN, { z: -4, relief: 4, order: 10 });
    this.marley = new Actor(stage.scene, art, MARLEY, { z: -1.5, relief: 3, order: 14 });
    for (const [who, x, y, w, h] of [['marley', 1170, 1430, 430, 620], ['kaitlyn', 420, 1300, 620, 900]] as const) {
      const box = new Mesh(new PlaneGeometry(w / 100, h / 100), new MeshBasicMaterial());
      at(x, y, 0, box.position);
      box.visible = false;
      stage.scene.add(box);
      stage.addTarget(box, who);
    }
  }

  ask(mood: Mood, column = 0): void {
    this.request = mood;
    this.column = column;
  }

  /** Marley and Kaitlyn stay worried while fireflies sit on the tail. */
  setTailFull(full: boolean): void {
    this.rest = full ? 'worried' : 'idle';
  }

  /** How bright the village is, from 0 to 1. It lights their faces. */
  setLight(light: number): void {
    this.light = light;
  }

  update(dtMs: number): void {
    const dt = Math.min(dtMs, 50);
    this.time += dt;
    this.elapsed += dt;
    const next = nextMood(this.mood, this.elapsed, this.rest, this.request);
    if (next !== this.mood || this.request) this.elapsed = 0;
    this.mood = next;
    this.request = null;

    let leap: Vector3 | null = null;
    if (this.mood === 'knock') {
      // Marley springs to the jar, swats it, and springs back.
      const t = this.elapsed / KNOCK_MS;
      const reach = Math.sin(Math.min(1, t * 1.15) * Math.PI);
      leap = this.leap.set((-7.2 + this.column * 4) * reach, (-5.6 + Math.sin(t * Math.PI * 2) * 0.8) * reach, 0);
    }
    const resting = this.mood === 'knock' ? this.rest : this.mood;
    this.kaitlyn.update(dt, this.time, resting, this.light, null);
    this.marley.update(dt, this.time, this.mood, this.light, leap);
  }
}
