import { Euler, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, Quaternion, SphereGeometry, Vector2, Vector3 } from 'three';
import type { SkinnedMesh } from 'three';
import { EYES, likeCatEye, likeNose, likeSkinUnderFur } from './cat.ts';
import { shareTurn } from './skull.ts';
import { Habits, LASTS_MS } from './habits.ts';
import type { Habit } from './habits.ts';
import { Spring } from './spring.ts';
import { TABLE_BACK } from './growth.ts';
import { JAR_X, JAR_Z } from './jarsView.ts';
import type { Actor } from './models.ts';
import { Dresser } from './outfits.ts';
import type { Act } from './mischief.ts';
import { Route, SWAT_HEADING } from './route.ts';
import type { Moment } from './route.ts';
import type { Stage } from './stage.ts';
import { likeEye, likeGloss, likeHair, likeSkin } from './people.ts';
import { glowTexture } from './symbols.ts';

export type Mood = 'idle' | 'worried' | 'wow' | 'pet' | 'yawn' | 'happy';

/** Moods that end by themselves. */
const LASTS: Partial<Record<Mood, number>> = { wow: 1500, pet: 2600 };
const HOLDS: Mood[] = ['yawn', 'happy'];

/** Decides the next mood. `rest` is the mood to fall back to: idle, or worried while the tail is full. */
export function nextMood(current: Mood, elapsedMs: number, rest: 'idle' | 'worried', request: Mood | null): Mood {
  if (request) return request;
  if (HOLDS.includes(current)) return current;
  const lasts = LASTS[current];
  if (lasts !== undefined && elapsedMs < lasts) return current;
  return rest;
}

const ease = (t: number): number => t * t * (3 - 2 * t);

const BLINK_MS = 300;
/** How far Marley's eyelids are closed during a blink, from 0 to 1 and back. They close faster than they open. */
export function blink(t: number): number {
  if (t <= 0 || t >= 1) return 0;
  return t < 0.3 ? ease(t / 0.3) : t < 0.5 ? 1 : ease((1 - t) / 0.5);
}

type Face = 'smile' | 'wow' | 'worry';
/** Kaitlyn is modeled in meters. This is one meter in the scene. */
const SCALE = 10.5;
const ROUGHNESS: Record<string, number> = { K_skin: 0.62, K_hair: 0.5, K_eye: 0.08, K_gloss: 0.25, K_cloth: 0.92 };

export const HOME = { x: 3.75, z: -3.75 };
const FACE_JARS = -0.36;
/** One unit of Marley's model, in the scene. A little smaller near the jars, where the camera is closest. */
const CAT_SCALE = 3.05;
/** One full round of the walk: how many poses, and how far he gets in his own size. */
const WALK_POSES = 8;
const STRIDE = 0.68;
/** Where Marley stands to swat each jar: behind it and to its left. */
const BESIDE = JAR_X.map((x) => ({ x: Math.max(-3.05, x - 1.05), z: JAR_Z - 2.15 }));
/** Marley's favorite bed: the middle of the village, on top of the roofs. */
const BED = { x: 0.2, z: 0.4, y: 1.15 };
const NAP_MS = 4600;
const CHASE_MS = 2700;
const PLAY_MS = 5600;
const PROUD_MS = 3200;
/** Between his teeth, in the shape of Marley's model. */
const TEETH = new Vector3(0, 1.0475, 0.9091);
/** When he bats at the firefly, in milliseconds from the start. */
const BATS = [1300, 2350, 3300];
/** Fireflies sit on the last bones of the tail. */
const PERCHES: [string, number][] = [['tail5', 0.13], ['tail4', 0.05], ['tail3', 0.02], ['tail5', 0.03], ['tail4', 0.12], ['tail3', 0.1]];

/** Everything loose on him follows the body like something with weight: swings in a second, and how soon it settles. */
const LOOSE: [string, string, number, number][] = [
  ['neck', 'chest', 5, 0.95], ['head', 'neck', 4.2, 0.72], ['earL', 'head', 7, 0.32], ['earR', 'head', 7, 0.32],
  ['tail0', 'hips', 3, 0.75], ['tail1', 'tail0', 2.6, 0.6], ['tail2', 'tail1', 2.3, 0.5], ['tail3', 'tail2', 2, 0.45], ['tail4', 'tail3', 1.8, 0.4], ['tail5', 'tail4', 1.7, 0.36],
];
/** No joint bends further than this away from its pose. */
const MOST_SWING = 0.8;
const UP = new Vector3(0, 1, 0);
/** What a cat at home likes to look at: the player, Kaitlyn, the jars, the village and the window. */
const SIGHTS = [new Vector3(0, 9, 13), new Vector3(0, 9, 13), new Vector3(-2.8, 4.4, -5.2), new Vector3(-2, 1, 6), new Vector3(2.5, 1, 6), new Vector3(0, 1, 0), new Vector3(8, 6.5, -8)];
/** How long he wiggles before he pounces. */
const STALK_MS = 1150;

const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));
/** Rises from 0 to 1 between two times. */
const ramp = (t: number, from: number, to: number): number => ease(clamp((t - from) / (to - from), 0, 1));

/** Kaitlyn and Marley at the table, as real 3D models. */
export class Cast {
  private mood: Mood = 'idle';
  private elapsed = 0;
  private rest: 'idle' | 'worried' = 'idle';
  private request: Mood | null = null;
  private time = 0;
  readonly marley: Actor;
  private route = new Route(HOME, { x: 4.7, z: 3.4 }, BESIDE, FACE_JARS);
  private weights = new Map<string, number>([['sit', 1]]);
  private yaw = FACE_JARS;
  private sum = new Quaternion();
  private lift = new Vector3();
  /** Marley steps toward the middle to stay in view while standing side-on. */
  private aside = 0;
  readonly dresser: Dresser;
  private contact: Mesh<PlaneGeometry, MeshBasicMaterial>;
  private kaitlyn: Actor;
  /** How strongly each face and each pose shows, from 0 to 1. */
  private faces: Record<Face, number> = { smile: 1, wow: 0, worry: 0 };
  private stance = { clap: 0, worry: 0 };
  private nextBlink = 1800;
  private turned = new Quaternion();
  private extra = new Quaternion();
  private angles = new Euler();
  private gaze = 0;
  private nod = 0;
  private roll = 0;
  private habits = new Habits();
  private habitAge = 0;
  private sightAt = SIGHTS[0];
  private side = 1;
  private springs = new Map(LOOSE.map(([name, , quick, damping]) => [name, new Spring(quick, damping)]));
  private ears = [{ wait: 900, turn: 0, flick: 0 }, { wait: 1700, turn: 0, flick: 0 }];
  private tipFlick = 0;
  private bounce = 0;
  private bounceSpeed = 0;
  private wasLeaping = false;
  private frames = new Map<string, Quaternion>();
  /** 'all' lets him wash, stretch and loaf; 'small' keeps him in his place; 'none' keeps him still. */
  roam: 'all' | 'small' | 'none' = 'all';
  /** Something that flies past, for him to follow with his eyes, or null. */
  watch: Vector3 | null = null;
  private catBlink = 2600;
  private size = 1;
  /** What Marley is up to by himself. */
  private act: { kind: Act; column: number; age: number; stage: 'stalking' | 'going' | 'doing' | 'back' } | null = null;
  /** How much longer Kaitlyn cannot believe it. */
  private amazed = 0;
  private toTeeth = new Vector3();
  private sight = new Vector2();
  private heed = new Vector2();
  /** The firefly Marley plays with, or null. */
  visitor: Vector3 | null = null;
  /** Marley pulls the cork off a jar, or lets it go again. */
  onCork: (column: number, taken: boolean) => void = () => {};

  constructor(stage: Stage, marley: Actor, kaitlyn: Actor) {
    this.kaitlyn = kaitlyn;
    this.marley = marley;
    for (const mesh of marley.meshes) {
      mesh.frustumCulled = false;
      mesh.castShadow = mesh.receiveShadow = true;
      const look = mesh.material as MeshStandardMaterial;
      // Drawn after the wires of the village, which show through everything drawn before them.
      look.transparent = true;
      mesh.renderOrder = 8;
      look.metalness = 0;
      look.roughness = 0.5;
      look.envMapIntensity = 1.1;
      if (look.name === 'M_eye') likeCatEye(look);
      else if (look.name === 'M_nose') likeNose(look);
      else if (look.name !== 'M_whisk') likeSkinUnderFur(look, look.name === 'M_face');
    }
    this.dresser = new Dresser(marley);
    const contact = new Mesh(new PlaneGeometry(1.5, 1.9).rotateX(-Math.PI / 2), new MeshBasicMaterial({ map: glowTexture(), color: '#140703', transparent: true, depthWrite: false }));
    contact.position.y = 0.006;
    this.contact = contact;
    stage.scene.add(marley.root, contact);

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
        look.color.set('#efd2c8');
        likeSkin(look);
      } else if (look.name === 'K_hair') {
        look.color.setRGB(1.16, 1.14, 1.1);
        likeHair(look, mesh.geometry);
      } else if (look.name === 'K_eye') likeEye(look);
      else if (look.name === 'K_gloss') likeGloss(look);
    }
    stage.scene.add(kaitlyn.root);

    for (const [who, x, y, z, r] of [['marley', 3.75, 2, -3.6, 1.8], ['kaitlyn', -2.65, 3, -5.6, 2.6]] as const) {
      const ball = new Mesh(new SphereGeometry(r, 10, 8), new MeshBasicMaterial());
      ball.position.set(x, y, z);
      ball.visible = false;
      stage.scene.add(ball);
      stage.addTarget(ball, who);
    }
  }

  /** How big Kaitlyn and Marley are next to the table. */
  setSize(size: number): void {
    this.size = size;
    const { root } = this.kaitlyn;
    root.scale.setScalar(SCALE * size);
    root.position.x = -3 * size;
    root.position.z = TABLE_BACK + (-6.55 - TABLE_BACK) * size;
  }

  ask(mood: Mood): void {
    this.request = mood;
  }

  /** True when Marley sits at home with nothing to do. */
  get calm(): boolean {
    return this.act === null && this.mood === 'idle' && this.route.resting;
  }

  /** True while he washes, stretches or loafs. */
  get busy(): boolean {
    return this.habits.deep;
  }

  get napping(): boolean {
    return this.act?.kind === 'nap';
  }

  /** Lets Marley do something silly. `column` is the jar whose cork he may steal. */
  misbehave(kind: Act, column = 0): void {
    if (!this.calm) return;
    this.act = { kind, column, age: 0, stage: kind === 'cork' ? 'stalking' : 'going' };
    if (kind === 'nap') this.route.visit(BED, this.time, NAP_MS);
  }

  /** Marley stops what he is doing and goes home. */
  behave(): void {
    if (!this.act) return;
    this.endAct();
    this.route.goHome(this.time);
  }

  private endAct(): void {
    const { act } = this;
    this.act = null;
    this.visitor = null;
    if (act?.kind === 'cork' && (act.stage === 'doing' || act.stage === 'back')) this.onCork(act.column, false);
  }

  /** Where Marley holds things: the place between his teeth, and which way it points. */
  teeth(at: Vector3, turn: Quaternion): void {
    const head = this.marley.bones.get('head')!;
    const { skeleton } = this.marley.meshes[0] as SkinnedMesh;
    head.updateWorldMatrix(true, false);
    at.copy(TEETH).applyMatrix4(skeleton.boneInverses[skeleton.bones.indexOf(head)]).applyMatrix4(head.matrixWorld);
    head.getWorldQuaternion(turn);
  }

  /** Plays his own little scene. Returns the way to face. */
  private perform(act: NonNullable<Cast['act']>, dt: number, moment: Moment, goal: Map<string, number>, facing: number): number {
    act.age += dt;
    const { age } = act;
    if (moment.kind !== 'rest') return facing;
    const home = this.route.resting;
    if (act.kind === 'chase') {
      // Round and round after his own tail, faster and faster, until he is dizzy.
      const t = Math.min(1, age / CHASE_MS);
      const step = (age / 48) % WALK_POSES;
      const whole = Math.floor(step);
      goal.clear();
      goal.set(`walk${whole}`, 1 - (step - whole)).set(`walk${(whole + 1) % WALK_POSES}`, step - whole);
      if (t === 1) {
        this.endAct();
        this.request = 'pet';
      }
      return FACE_JARS + ease(t) * Math.PI * 6;
    }
    if (act.kind === 'firefly') return this.playWithFirefly(age, goal);
    if (act.kind === 'nap') {
      if (home && act.stage === 'doing') this.endAct();
      if (home) return facing;
      if (act.stage === 'going') {
        act.stage = 'doing';
        this.amazed = 2200;
      }
      goal.clear();
      goal.set('sleep', 1);
      return FACE_JARS;
    }
    // The cork: he takes aim, his bottom wiggles, and off he goes. A quick paw, then home with the loot.
    if (act.stage === 'stalking') {
      const jar = BESIDE[act.column];
      goal.clear();
      goal.set('crouch', 1);
      if (age >= STALK_MS) {
        act.stage = 'going';
        this.route.visit(jar, this.time, 500);
      }
      return Math.atan2(jar.x - HOME.x, jar.z - HOME.z);
    }
    if (act.stage === 'going' && !home) {
      act.stage = 'doing';
      act.age = 0;
    }
    if (act.stage === 'doing' && !home) {
      if (age < 210) {
        goal.clear();
        goal.set('swat', 1);
        if (age >= 110 && age - dt < 110) {
          this.onCork(act.column, true);
          this.amazed = 1500;
        }
      }
      return SWAT_HEADING;
    }
    if (act.stage === 'doing') {
      act.stage = 'back';
      act.age = 0;
    } else if (act.stage === 'back' && age > PROUD_MS) this.endAct();
    return facing;
  }

  private playWithFirefly(age: number, goal: Map<string, number>): number {
    const at = (this.visitor ??= new Vector3());
    const around = age / 520;
    const { size } = this;
    // It circles in front of him, sits on his nose for a moment, and flies off.
    this.teeth(this.toTeeth, this.turned);
    const nose = this.toTeeth;
    nose.y += 0.52 * size;
    const near = ease(Math.min(1, Math.max(0, (age - 3500) / 500)));
    const gone = Math.max(0, (age - 4900) / (PLAY_MS - 4900));
    at.set(HOME.x + Math.sin(around) * 1.7 * size - 0.4, (3.6 + Math.sin(around * 1.9) * 0.55) * size, HOME.z + (2.1 + Math.cos(around) * 0.5) * size);
    at.lerp(nose, near);
    at.y += gone * gone * 5;
    at.x -= gone * 1.6;
    if (age > 2620 && age < BATS[2]) {
      goal.clear();
      goal.set('crouch', 1);
    }
    if (BATS.some((from) => age >= from && age < from + 260)) {
      goal.clear();
      goal.set('swat', 1);
    }
    if (age >= PLAY_MS) {
      this.endAct();
      this.request = 'wow';
    }
    return FACE_JARS + Math.sin(around) * 0.45 * (1 - near);
  }

  /** Sends Marley to a jar. Returns how long until it is knocked over. */
  knock(column: number): number {
    this.endAct();
    if (this.mood !== 'worried') this.request = 'idle';
    return this.route.knock(column, this.time);
  }

  setTailFull(full: boolean): void {
    this.rest = full ? 'worried' : 'idle';
  }

  /** Where firefly `i` sits on Marley's tail. */
  tail(i: number, target: Vector3): Vector3 {
    const [bone, along] = PERCHES[i % PERCHES.length];
    const b = this.marley.bones.get(bone)!;
    b.updateWorldMatrix(true, false);
    target.set(0, along, 0).applyMatrix4(b.matrixWorld);
    target.y += 0.12;
    return target;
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
    const { mood, time, weights } = this;
    const moment = this.route.at(time);
    const goal = new Map<string, number>();
    const floor = moment.kind === 'rest' ? moment.height : 0;
    let { height, heading } = moment;
    if (moment.kind === 'leap') {
      // Crouch, spring, stretch out, and land on the front paws first.
      const t = moment.progress;
      const crouch = Math.max(0, 1 - Math.abs(t - 0.08) / 0.13);
      const land = Math.max(0, 1 - Math.abs(t - 0.88) / 0.15);
      goal.set('crouch', crouch).set('land', land).set('leap', Math.max(0, 1 - crouch - land));
    } else if (moment.kind === 'walk') {
      const step = ((moment.walked / (STRIDE * CAT_SCALE * this.size)) * WALK_POSES) % WALK_POSES;
      const whole = Math.floor(step);
      goal.set(`walk${whole}`, 1 - (step - whole)).set(`walk${(whole + 1) % WALK_POSES}`, step - whole);
    } else if (moment.kind === 'swat') {
      goal.set('swat', 1);
    } else if (mood === 'worried') {
      goal.set('worried', 1);
      heading = 1.15;
      this.route.goHome(time);
    } else if (mood === 'yawn') goal.set('sleep', 1);
    else goal.set('sit', 1);
    const home = moment.kind === 'rest' && this.route.resting;
    if (this.roam === 'small') this.habits.hush();
    const habit = this.habits.update(dt, this.roam !== 'none' && this.calm && this.watch === null);
    if (habit && habit.age < this.habitAge) this.beginHabit();
    this.habitAge = habit?.age ?? Infinity;
    if (habit) this.doHabit(habit.kind, habit.age, goal);
    if (mood === 'pet' && home) {
      // Kneading: one front paw after the other, as on a soft blanket.
      const press = Math.sin(this.elapsed / 175) * ramp(this.elapsed, 150, 500);
      goal.set('sit', 1 - Math.abs(press)).set(press > 0 ? 'kneadL' : 'kneadR', Math.abs(press));
    }
    if (this.act) heading = this.perform(this.act, dt, moment, goal, heading);

    // Poses melt into each other. Fast moves melt faster.
    const melt = 1 - Math.exp(-dt / (moment.kind === 'rest' ? 130 : moment.kind === 'walk' ? 26 : 32));
    for (const name of new Set([...weights.keys(), ...goal.keys()])) {
      const w = (weights.get(name) ?? 0) + ((goal.get(name) ?? 0) - (weights.get(name) ?? 0)) * melt;
      if (w < 0.002) weights.delete(name);
      else weights.set(name, w);
    }
    const { bones, poses, lifts, root } = this.marley;
    for (const [name, bone] of bones) {
      let total = 0;
      for (const [pose, w] of weights) {
        const turn = poses[pose].get(name);
        if (!turn) continue;
        total += w;
        if (total === w) this.sum.copy(turn);
        else this.sum.slerp(turn, w / total);
      }
      if (total > 0) bone.quaternion.copy(this.sum);
    }
    this.lift.set(0, 0, 0);
    let all = 0;
    for (const [pose, w] of weights) {
      this.lift.addScaledVector(lifts[pose], w);
      all += w;
    }
    bones.get('hips')!.position.copy(this.lift.divideScalar(all || 1));

    // Small signs of life on top of the poses.
    const lean = (name: string, x: number, y: number, z: number): void => {
      bones.get(name)?.quaternion.multiply(this.extra.setFromEuler(this.angles.set(x, y, z)));
    };
    const still = moment.kind === 'rest' ? 1 : 0;
    // The tail is never quite still: a slow wave runs down to the tip, which now and then has ideas of its own.
    const quick = mood === 'happy' || mood === 'pet' ? 2 : 1;
    const heavy = mood === 'worried' ? 0.35 : 1;
    this.tipFlick = Math.max(0, this.tipFlick - dt / 620);
    const tip = Math.sin(this.tipFlick * Math.PI * 4) * this.tipFlick * 0.8;
    for (let i = 1; i < 6; i++) lean(`tail${i}`, 0, 0, Math.sin((time / 640) * quick - i * 0.6) * (0.035 + 0.02 * i) * heavy + (i > 3 ? tip : 0));
    const asleep = goal.has('sleep') || goal.has('loaf');
    const breath = Math.sin(time / (asleep ? 900 : 620));
    lean('chest', breath * 0.014, 0, 0);
    const wiggling = this.act?.stage === 'stalking' ? ramp(this.act.age, 250, 600) : this.act?.kind === 'firefly' && goal.has('crouch') ? 1 : 0;
    if (wiggling > 0) this.wiggle(Math.sin(time / 48) * 0.15 * wiggling);
    // The eyes jump to something first. The head comes after them.
    const heed = this.heed;
    heed.set(0, 0);
    let tilt = 0;
    if (home && mood === 'idle' && this.watch) this.toward(this.watch, heed);
    else if (habit && (habit.kind === 'look' || habit.kind === 'love' || habit.kind === 'tilt')) {
      this.toward(this.sightAt, heed);
      if (habit.kind === 'tilt') tilt = this.side * 0.36 * ramp(habit.age, 120, 420) * (1 - ramp(habit.age, 1600, 2000));
    }
    const later = 1 - Math.exp(-dt / 85);
    this.gaze += (heed.x - this.gaze) * later;
    this.nod += (-heed.y * 0.8 - this.nod) * later;
    this.roll += (tilt - this.roll) * later;
    if (mood === 'pet' && home) {
      // He pushes his head into the hand.
      const press = ramp(this.elapsed, 0, 300) * (1 - ramp(this.elapsed, 2200, 2600));
      lean('head', (0.10 + Math.sin(this.elapsed / 260) * 0.12) * press, Math.sin(this.elapsed / 390) * 0.22 * press, Math.sin(this.elapsed / 390 + 0.7) * 0.26 * press);
    } else if (mood !== 'worried') {
      const licking = habit?.kind === 'wash' ? (habit.age < 2600 ? ramp(habit.age, 450, 700) : 0) : 0;
      lean('head', this.nod + Math.sin(time / 82) * 0.10 * licking, this.gaze, this.roll);
    }
    shareTurn(bones.get('neck')!.quaternion, bones.get('head')!.quaternion, poses.stand.get('head')!);
    // Each ear listens on its own.
    this.ears.forEach((ear, i) => {
      ear.wait -= dt;
      ear.flick = Math.max(0, ear.flick - dt / 260);
      if (ear.wait < 0) {
        const what = Math.random();
        ear.wait = 700 + Math.random() * 2900;
        if (what < 0.3) ear.flick = 1;
        else ear.turn = what < 0.6 ? 0 : (what - 0.75) * 2.4;
      }
      const out = i === 0 ? 1 : -1;
      const alert = mood === 'idle' && still ? 1 : 0.3;
      lean(i === 0 ? 'earL' : 'earR', 0, ear.turn * alert * out, Math.sin(ear.flick * Math.PI * 3) * ear.flick * 0.55 * out);
    });
    this.catBlink -= dt;
    if (this.catBlink < -BLINK_MS) this.catBlink = 2300 + ((time * 11) % 3100);
    const open = mood === 'worried' || mood === 'wow' ? -0.16 : 0;
    const shut = (mood === 'yawn' || goal.has('sleep')) && moment.kind === 'rest' ? 1 : mood === 'pet' || mood === 'happy' ? 1 : this.catBlink < 0 ? Math.max(open, blink(-this.catBlink / BLINK_MS)) : open;
    const drowsy = habit ? this.drowsy(habit.kind, habit.age) : 0;
    // Lids fall fast and never jump.
    const { lids, smile, look, pupil } = EYES;
    lids.value = Math.min(1, lids.value + (Math.max(shut, drowsy) * 1.08 - lids.value) * (1 - Math.exp(-dt / (drowsy > shut ? 90 : 16))));
    smile.value += ((mood === 'happy' || mood === 'pet' ? 1 : habit?.kind === 'love' || habit?.kind === 'wash' ? 0.7 : 0) - smile.value) * (1 - Math.exp(-dt / 60));
    // His eyes wander a little by themselves, and follow a firefly that comes to play.
    const slow = 1 - Math.exp(-dt / 28);
    // Tiny jumps, as real eyes make them.
    const jump = Math.floor(time / 640);
    this.sight.set(clamp((heed.x - this.gaze) * 0.45 + this.gaze * 0.10, -0.2, 0.2) + Math.sin(jump * 12.9) * 0.018, clamp((heed.y + this.nod) * 0.3, -0.14, 0.14) + 0.01);
    if (this.visitor) {
      const head = bones.get('head')!;
      this.toTeeth.copy(this.visitor);
      head.worldToLocal(this.toTeeth).normalize();
      this.sight.set(Math.max(-0.2, Math.min(0.2, this.toTeeth.x * 0.3)), Math.max(-0.14, Math.min(0.14, this.toTeeth.z * -0.2)));
    }
    look.value.lerp(this.sight, slow);
    const wide = mood === 'worried' || mood === 'wow' || this.act || this.watch || habit?.kind === 'tilt' ? 1 : 0.9;
    pupil.value += (wide - pupil.value) * (1 - Math.exp(-dt / 260));

    if (moment.kind === 'rest' && (mood === 'happy' || mood === 'wow')) height = floor + Math.abs(Math.sin(this.elapsed / 210)) * 0.55 * Math.max(0, 1 - this.elapsed / 2600);
    const turnBy = Math.atan2(Math.sin(heading - this.yaw), Math.cos(heading - this.yaw));
    this.yaw += turnBy * (1 - Math.exp(-dt / (moment.kind === 'rest' ? 160 : 55)));
    this.sway(dt);
    const near = Math.min(1, Math.max(0, (moment.position.z + 2) / 9));
    const size = CAT_SCALE * (1 - 0.16 * near) * this.size;
    // A smaller cat steps closer to the jars, so the paw still reaches them.
    const reach = (1 - this.size) * Math.min(1, Math.max(0, moment.position.z / (JAR_Z - 2.15)));
    const x = moment.position.x + this.aside + reach * 1.05;
    const z = moment.position.z + reach * 2.15;
    // He stretches out in the air, and gives a little when he lands.
    const leaping = moment.kind === 'leap';
    if (this.wasLeaping && (!leaping || moment.progress < 0.1)) this.bounceSpeed -= 2.1;
    this.wasLeaping = leaping;
    const airy = leaping && moment.progress > 0.2 && moment.progress < 0.8 ? 0.04 : 0;
    for (let i = 0; i < 4; i++) {
      this.bounceSpeed += ((airy - this.bounce) * 760 - this.bounceSpeed * 19) * (dt / 4000);
      this.bounce += this.bounceSpeed * (dt / 4000);
    }
    const tall = 1 + this.bounce + breath * (asleep ? 0.012 : 0.004);
    root.scale.set(size * (1 - this.bounce * 0.5), size * tall, size * (1 - this.bounce * 0.5));
    root.rotation.y = this.yaw;
    const shiver = mood === 'worried' && still ? Math.sin(time / 45) * 0.018 : mood === 'pet' ? Math.sin(time / 9) * 0.004 : 0;
    this.aside += ((mood === 'worried' && still ? -1.15 : 0) - this.aside) * (1 - Math.exp(-dt / 170));
    root.position.set(x + shiver, height, z);
    this.contact.position.set(x, floor + 0.02, z);
    this.contact.rotation.y = this.yaw;
    this.contact.scale.setScalar(size * (1 + (height - floor) * 0.12));
    this.contact.material.opacity = 1 / (1 + (height - floor) * 1.4);
  }

  /** Picks what he looks at, and to which side he tilts his head. */
  private beginHabit(): void {
    const others = SIGHTS.filter((s) => s !== this.sightAt);
    this.sightAt = others[Math.floor(Math.random() * others.length)];
    this.side = Math.random() < 0.5 ? -1 : 1;
  }

  /** The poses of the things he does by himself. */
  private doHabit(kind: Habit, age: number, goal: Map<string, number>): void {
    if (kind === 'flick' && age < 40) this.tipFlick = 1;
    if (kind === 'tilt') this.sightAt = SIGHTS[0];
    if (kind === 'wash') {
      // A few licks on the paw, then over the ear and down the cheek, again and again.
      goal.clear();
      if (age < 2600) goal.set('lick', 1);
      else if (age < LASTS_MS.wash - 500) {
        const down = 0.5 - 0.5 * Math.cos((age - 2600) / 165);
        goal.set('washA', 1 - down).set('washB', down);
      } else goal.set('sit', 1);
    } else if (kind === 'stretch') {
      goal.clear();
      goal.set(age < 2500 ? 'stretch' : age < 3200 ? 'stand' : 'sit', 1);
    } else if (kind === 'loaf') {
      goal.clear();
      goal.set(age < LASTS_MS.loaf - 600 ? 'loaf' : 'sit', 1);
    }
  }

  /** How far his eyes close while he enjoys himself. A slow blink is how a cat says that it loves you. */
  private drowsy(kind: Habit, age: number): number {
    if (kind === 'love') return ramp(age, 250, 700) * (1 - ramp(age, 1050, 1600));
    if (kind === 'wash') return ramp(age, 300, 600) * (1 - ramp(age, LASTS_MS.wash - 700, LASTS_MS.wash - 300));
    if (kind === 'stretch') return ramp(age, 500, 900) * (1 - ramp(age, 2000, 2400));
    if (kind === 'loaf') return 0.45 * ramp(age, 1200, 2600) * (1 - ramp(age, 9600, 10_400)) + 0.55 * Math.max(0, Math.sin(age / 900)) ** 3 * ramp(age, 1200, 2600) * (1 - ramp(age, 9600, 10_400));
    return 0;
  }

  /** Which way his head has to turn to face a place: to the side and up, as far as a neck can. */
  private toward(place: Vector3, out: Vector2): void {
    const from = this.marley.bones.get('head')!.getWorldPosition(this.toTeeth);
    const side = Math.atan2(place.x - from.x, place.z - from.z) - this.yaw;
    const up = Math.atan2(place.y - from.y - 0.6, Math.hypot(place.x - from.x, place.z - from.z));
    out.set(clamp(Math.atan2(Math.sin(side), Math.cos(side)), -0.85, 0.85), clamp(up, -0.4, 0.4));
  }

  /** His bottom swings from side to side while his chest and head stay on the target. */
  private wiggle(angle: number): void {
    const { bones } = this.marley;
    const hips = bones.get('hips')!.quaternion;
    hips.premultiply(this.extra.setFromAxisAngle(UP, angle));
    this.lift.copy(UP).applyQuaternion(this.extra.copy(hips).invert());
    bones.get('spine')!.quaternion.premultiply(this.extra.setFromAxisAngle(this.lift, -angle));
  }

  /** Head, ears and tail have weight: they follow the body a moment later, and swing. */
  private sway(dt: number): void {
    const { bones } = this.marley;
    const { frames, turned, extra } = this;
    const frame = (name: string): Quaternion => {
      let f = frames.get(name);
      if (!f) frames.set(name, (f = new Quaternion()));
      return f;
    };
    frame('root').setFromAxisAngle(UP, this.yaw);
    for (const [name, parent] of [['hips', 'root'], ['spine', 'hips'], ['chest', 'spine']]) frame(name).copy(frame(parent)).multiply(bones.get(name)!.quaternion);
    for (const [name, parent] of LOOSE) {
      const bone = bones.get(name);
      if (!bone) continue;
      const goal = turned.copy(frame(parent)).multiply(bone.quaternion);
      const at = this.springs.get(name)!.follow(goal, dt);
      const off = at.angleTo(goal);
      if (off > MOST_SWING) at.slerp(goal, 1 - MOST_SWING / off);
      frame(name).copy(at);
      bone.quaternion.copy(extra.copy(frame(parent)).invert()).multiply(at);
    }
  }

  private moveKaitlyn(dt: number): void {
    const { mood, time, faces, stance } = this;
    const worried = (this.rest === 'worried' && mood !== 'happy' && mood !== 'wow') || mood === 'yawn';
    this.amazed = Math.max(0, this.amazed - dt);
    const glad = mood === 'wow' || mood === 'happy' || this.amazed > 0;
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
    this.kaitlyn.root.position.y = this.size * (-1.05 * SCALE + (mood === 'happy' ? Math.abs(Math.sin(this.elapsed / 190)) * 0.25 * Math.max(0, 1 - this.elapsed / 3000) : 0));
  }
}
