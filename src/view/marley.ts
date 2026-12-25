import { Color, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, SphereGeometry, Texture, Vector3 } from 'three';
import { JAR_X, JAR_Z } from './jarsView.ts';
import { copy } from './models.ts';
import type { ModelName, Models } from './models.ts';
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

const HOME = new Vector3(3.35, 0, -4.9);
const FACE_JARS = -0.42;
const POSES: Record<'sit' | 'alert' | 'sleep', { model: ModelName; height: number; turn: number }> = {
  sit: { model: 'marley', height: 5.1, turn: FACE_JARS },
  alert: { model: 'marley_alert', height: 4.6, turn: 0.1 },
  sleep: { model: 'marley_sleep', height: 3.1, turn: -0.1 },
};
/** Fireflies sit along the raised tail. Given as shares of the alert model's width and height. */
const TAIL: [number, number][] = [[-0.45, 0.97], [-0.42, 0.8], [-0.36, 0.64], [-0.38, 0.88], [-0.4, 0.72], [-0.3, 0.55]];

/** Kaitlyn and Marley at the table, as real 3D models. */
export class Cast {
  private mood: Mood = 'idle';
  private elapsed = 0;
  private rest: 'idle' | 'worried' = 'idle';
  private request: Mood | null = null;
  private column = 0;
  private time = 0;
  private pop = 1;
  private marley = new Group();
  private poses = new Map<string, Mesh>();
  private pose = '';
  private kaitlyn: Mesh;
  private kaitlynLook: MeshStandardMaterial;
  private kaitlynHeight = 8.5;
  private faces: Record<'smile' | 'wow' | 'worry', Texture>;
  private face = 'smile';
  private nod = 1;
  private gaze = 0;

  constructor(stage: Stage, models: Models, faces: Record<'smile' | 'wow' | 'worry', Texture>) {
    this.faces = faces;
    for (const [name, p] of Object.entries(POSES)) {
      const mesh = copy(models[p.model], p.height, true);
      mesh.rotation.y = p.turn;
      mesh.visible = false;
      // Black fur needs a soft edge of light to stand out at night.
      rimLight(mesh.material, '#93a4e8', 0.22);
      this.poses.set(name, mesh);
      this.marley.add(mesh);
    }
    this.marley.position.copy(HOME);
    stage.scene.add(this.marley);

    const kaitlyn = copy(models.kaitlyn, this.kaitlynHeight, true);
    kaitlyn.position.set(-2.65, -2.1, -6.2);
    rimLight(kaitlyn.material, '#ffcf9a', 0.16);
    this.kaitlyn = kaitlyn;
    this.kaitlynLook = kaitlyn.material;
    // Her picture already holds soft light and shade, so most of it shows as painted and little is lit again.
    softLook(this.kaitlynLook, 0.58, 0.5);
    kaitlyn.receiveShadow = kaitlyn.castShadow = false;
    stage.scene.add(kaitlyn);

    for (const [who, x, y, z, r] of [['marley', 3.35, 2, -4.6, 1.9], ['kaitlyn', -2.65, 3, -5.6, 2.6]] as const) {
      const ball = new Mesh(new SphereGeometry(r, 10, 8), new MeshBasicMaterial());
      ball.position.set(x, y, z);
      ball.visible = false;
      stage.scene.add(ball);
      stage.addTarget(ball, who);
    }
    this.setPose('sit');
  }

  ask(mood: Mood, column = 0): void {
    this.request = mood;
    this.column = column;
  }

  setTailFull(full: boolean): void {
    this.rest = full ? 'worried' : 'idle';
  }

  /** Where firefly `i` sits on Marley's tail. */
  tail(i: number, target: Vector3): Vector3 {
    const mesh = this.poses.get('alert')!;
    const box = mesh.geometry.boundingBox!;
    const [u, v] = TAIL[i % TAIL.length];
    target.set(u * (box.max.x - box.min.x), v * (box.max.y - box.min.y) + 0.06, 0.12);
    mesh.updateWorldMatrix(true, false);
    return target.applyMatrix4(mesh.matrixWorld);
  }

  update(dtMs: number): void {
    const dt = Math.min(dtMs, 50);
    this.time += dt;
    this.elapsed += dt;
    const next = nextMood(this.mood, this.elapsed, this.rest, this.request);
    if (next !== this.mood || this.request) {
      this.elapsed = 0;
      if (next === 'wow' || next === 'happy') this.nod = 0;
    }
    this.mood = next;
    this.request = null;
    this.moveMarley(dt);
    this.moveKaitlyn(dt);
  }

  private moveMarley(dt: number): void {
    const { mood, time } = this;
    this.setPose(mood === 'worried' ? 'alert' : mood === 'yawn' ? 'sleep' : 'sit');
    this.pop = Math.min(1, this.pop + dt / 260);
    const squash = Math.sin(this.pop * Math.PI) * 0.12;
    const breath = Math.sin(time / 800) * 0.008;
    this.marley.scale.set(1 + squash * 0.6 - breath * 0.4, 1 - squash + breath, 1 + squash * 0.6);
    this.marley.position.copy(HOME);
    // Leaning back a little shows more of the face to the camera above.
    this.marley.rotation.set(-0.14, 0, 0);
    if (mood === 'knock') {
      // Marley pounces beside the jar, swats it, and springs back.
      const t = this.elapsed / KNOCK_MS;
      const go = t < 0.42 ? (t / 0.42) ** 0.7 : 1 - ((t - 0.42) / 0.58) ** 1.6;
      const x = JAR_X[this.column] - 2.1;
      this.marley.position.x += (x - HOME.x) * go;
      this.marley.position.z += (JAR_Z - 1.4 - HOME.z) * go;
      this.marley.position.y = Math.sin(Math.min(1, t / 0.84) * Math.PI * (t < 0.42 ? 1 : 1)) * 1.7;
      this.marley.rotation.y = 0.9 * go;
      this.marley.rotation.z = -0.3 * go;
      this.marley.scale.multiplyScalar(1 - 0.38 * go);
    } else if (mood === 'worried') {
      this.marley.position.x += Math.sin(time / 45) * 0.018;
    } else if (mood === 'happy' || mood === 'wow') {
      this.marley.position.y = Math.abs(Math.sin(this.elapsed / 210)) * 0.55 * Math.max(0, 1 - this.elapsed / 2600);
    } else if (mood === 'pet') {
      this.marley.rotation.z = Math.sin(this.elapsed / 130) * 0.05;
    } else {
      // Marley looks around now and then.
      this.gaze += ((Math.sin(time / 2700) > 0.55 ? 0.3 : 0) - this.gaze) * Math.min(1, dt / 350);
      this.marley.rotation.y = this.gaze;
    }
  }

  private moveKaitlyn(dt: number): void {
    const { mood, time } = this;
    const face = this.rest === 'worried' && mood !== 'happy' && mood !== 'wow' ? 'worry' : mood === 'wow' || mood === 'happy' ? 'wow' : mood === 'yawn' ? 'worry' : 'smile';
    if (face !== this.face) {
      this.face = face;
      this.kaitlynLook.map = this.kaitlynLook.emissiveMap = this.faces[face as 'smile'];
      this.nod = 0;
    }
    this.nod = Math.min(1, this.nod + dt / 420);
    const bounce = Math.sin(this.nod * Math.PI);
    const cheer = mood === 'happy' ? Math.abs(Math.sin(this.elapsed / 190)) * Math.max(0, 1 - this.elapsed / 3000) : 0;
    this.kaitlyn.rotation.set(-0.2 + bounce * 0.05 + Math.sin(time / 2100) * 0.012, 0.3 + Math.sin(time / 2900) * 0.05, Math.sin(time / 2500) * 0.015);
    this.kaitlyn.position.y = -2.1 + bounce * 0.16 + cheer * 0.4 + Math.sin(time / 1100) * 0.02;
  }

  private setPose(name: string): void {
    if (name === this.pose) return;
    this.pose = name;
    this.pop = 0;
    for (const [key, mesh] of this.poses) mesh.visible = key === name;
  }
}

/** Shows a share of the picture as painted, and lights the rest softly. */
function softLook(look: MeshStandardMaterial, painted: number, lit: number): void {
  look.emissive.setScalar(painted);
  look.emissiveMap = look.map;
  look.color.setScalar(lit);
  look.roughness = 1;
  look.envMapIntensity = 0.4;
}

/** Adds a soft colored edge, as if lit from behind. */
function rimLight(look: MeshStandardMaterial, color: string, strength: number): void {
  const c = new Color(color).multiplyScalar(strength);
  look.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `outgoingLight += vec3(${c.r.toFixed(3)}, ${c.g.toFixed(3)}, ${c.b.toFixed(3)}) * pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 2.6);
       #include <opaque_fragment>`,
    );
  };
}
