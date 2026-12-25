import { Color, Euler, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, Quaternion, SphereGeometry, Vector3 } from 'three';
import { JAR_X, JAR_Z } from './jarsView.ts';
import { copy } from './models.ts';
import type { ModelName, Models, Person } from './models.ts';
import type { Stage } from './stage.ts';
import { glowTexture } from './symbols.ts';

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

type Face = 'smile' | 'wow' | 'worry';
/** Kaitlyn is modeled in meters. This is one meter in the scene. */
const SCALE = 10.5;
const ROUGHNESS: Record<string, number> = { K_skin: 0.62, K_hair: 0.5, K_eye: 0.08, K_gloss: 0.25, K_cloth: 0.92 };
const ease = (t: number): number => t * t * (3 - 2 * t);

const HOME = new Vector3(3.75, 0, -3.75);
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
  private kaitlyn: Person;
  /** How strongly each face and each pose shows, from 0 to 1. */
  private faces: Record<Face, number> = { smile: 1, wow: 0, worry: 0 };
  private stance = { clap: 0, worry: 0 };
  private nextBlink = 1800;
  private turned = new Quaternion();
  private extra = new Quaternion();
  private angles = new Euler();
  private gaze = 0;

  constructor(stage: Stage, models: Models, kaitlyn: Person) {
    this.kaitlyn = kaitlyn;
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
    // A soft shadow where Marley touches the table.
    const contact = new Mesh(new PlaneGeometry(4.6, 3.8).rotateX(-Math.PI / 2), new MeshBasicMaterial({ map: glowTexture(), color: '#140703', transparent: true, depthWrite: false }));
    contact.position.y = 0.02;
    this.marley.add(contact);
    stage.scene.add(this.marley);

    // The table top is level with the middle of her body. She sits on a chair behind it.
    kaitlyn.root.scale.setScalar(SCALE);
    kaitlyn.root.position.set(-3, -1.05 * SCALE, -6.55);
    kaitlyn.root.rotation.y = 0.2;
    for (const mesh of kaitlyn.meshes) {
      mesh.frustumCulled = false;
      mesh.castShadow = mesh.receiveShadow = true;
      const look = mesh.material as MeshStandardMaterial;
      look.roughness = ROUGHNESS[look.name] ?? 0.7;
      look.metalness = 0;
      look.envMapIntensity = look.name === 'K_eye' ? 2.2 : 0.7;
      // Warm evening tones: the room's light is cool and bright, and would wash her out.
      if (look.name === 'K_skin') {
        look.color.set('#f1c7aa');
        glowSoftly(look, '#ff8a5c', 0.28, 0.16);
      } else if (look.name === 'K_hair') {
        look.color.setRGB(1.75, 1.45, 1.25);
        glowSoftly(look, '#ffb070', 0.3, 0.3);
      }
      else if (look.name !== 'K_cloth') glowSoftly(look, '#ffffff', 0, 0.35);
    }
    stage.scene.add(kaitlyn.root);

    for (const [who, x, y, z, r] of [['marley', 3.75, 2, -3.6, 1.9], ['kaitlyn', -2.65, 3, -5.6, 2.6]] as const) {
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
    this.marley.rotation.set(0, 0, 0);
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
      this.marley.position.x += Math.sin(time / 45) * 0.018 - 0.75;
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
    const { mood, time, faces, stance } = this;
    const worried = (this.rest === 'worried' && mood !== 'happy' && mood !== 'wow') || mood === 'yawn';
    const glad = mood === 'wow' || mood === 'happy';
    const near = (now: number, goal: number, ms: number): number => now + (goal - now) * (1 - Math.exp(-dt / ms));
    faces.smile = near(faces.smile, worried || glad ? 0 : 1, 110);
    faces.wow = near(faces.wow, glad ? 1 : 0, 110);
    faces.worry = near(faces.worry, worried ? 1 : 0, 110);
    stance.clap = near(stance.clap, mood === 'happy' ? 1 : 0, 150);
    stance.worry = near(stance.worry, this.rest === 'worried' && worried ? 1 : 0, 170);
    this.nextBlink -= dt;
    if (this.nextBlink < -160) this.nextBlink = 1700 + ((time * 7) % 2600);
    const blink = this.nextBlink < 0 ? Math.sin((-this.nextBlink / 160) * Math.PI) : 0;
    for (const mesh of this.kaitlyn.meshes) {
      const names = mesh.morphTargetDictionary;
      if (!names || !mesh.morphTargetInfluences) continue;
      for (const [name, value] of Object.entries({ ...faces, blink })) if (name in names) mesh.morphTargetInfluences[names[name]] = value;
    }

    const beat = 0.5 + 0.5 * Math.sin(time / 75);
    const { bones, poses } = this.kaitlyn;
    for (const [name, bone] of bones) {
      const rest = poses.rest.get(name);
      if (!rest) continue;
      bone.quaternion.copy(rest);
      if (stance.clap > 0.001) bone.quaternion.slerp(this.turned.copy(poses.clapA.get(name)!).slerp(poses.clapB.get(name)!, beat), ease(stance.clap));
      if (stance.worry > 0.001) bone.quaternion.slerp(poses.worry.get(name)!, ease(stance.worry));
    }
    const lean = (name: string, x: number, y: number, z: number): void => {
      bones.get(name)?.quaternion.multiply(this.extra.setFromEuler(this.angles.set(x, y, z)));
    };
    const breath = Math.sin(time / 1050);
    lean('chest', breath * 0.012, 0, 0);
    lean('neck', -breath * 0.008, 0, Math.sin(time / 2600) * 0.02);
    // She looks at the village, then at Marley, then at the player.
    const look = Math.sin(time / 3100);
    lean('head', glad ? Math.sin(time / 150) * 0.03 : 0, look * 0.09 + (worried ? 0.08 : 0), Math.sin(time / 2300) * 0.025);
    const down = worried || glad ? 0.02 : 0.10 + look * 0.05;
    for (const eye of ['eyeL', 'eyeR']) lean(eye, -down, 0, look * 0.12);
    this.kaitlyn.root.position.y = -1.05 * SCALE + (mood === 'happy' ? Math.abs(Math.sin(this.elapsed / 190)) * 0.25 * Math.max(0, 1 - this.elapsed / 3000) : 0);
  }

  private setPose(name: string): void {
    if (name === this.pose) return;
    this.pose = name;
    this.pop = 0;
    for (const [key, mesh] of this.poses) mesh.visible = key === name;
  }
}

/** Skin and hair let some light through, so they never go flat black in shadow and get a warm edge. */
function glowSoftly(look: MeshStandardMaterial, edge: string, strength: number, own: number): void {
  const c = new Color(edge).multiplyScalar(strength);
  look.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `float side = pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 3.0);
       outgoingLight += diffuseColor.rgb * (${own.toFixed(3)} + vec3(${c.r.toFixed(3)}, ${c.g.toFixed(3)}, ${c.b.toFixed(3)}) * side * 2.0);
       #include <opaque_fragment>`,
    );
  };
  look.customProgramCacheKey = () => `soft${edge}${strength}${own}`;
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
