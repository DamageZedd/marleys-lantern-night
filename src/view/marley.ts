import { Color, Euler, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, Quaternion, SphereGeometry, Vector3 } from 'three';
import { TABLE_BACK } from './growth.ts';
import { JAR_X, JAR_Z } from './jarsView.ts';
import type { Actor } from './models.ts';
import { Dresser } from './outfits.ts';
import { Route } from './route.ts';
import type { Stage } from './stage.ts';
import { glowTexture } from './symbols.ts';

export type Mood = 'idle' | 'worried' | 'wow' | 'pet' | 'yawn' | 'happy';

/** Moods that end by themselves. */
const LASTS: Partial<Record<Mood, number>> = { wow: 1500, pet: 1200 };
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

export const HOME = { x: 3.75, z: -3.75 };
const FACE_JARS = -0.36;
const SPLAY = -0.42;
/** One unit of Marley's model, in the scene. A little smaller near the jars, where the camera is closest. */
const CAT_SCALE = 3.05;
/** Where Marley stands to swat each jar: behind it and to its left. */
const BESIDE = JAR_X.map((x) => ({ x: Math.max(-3.05, x - 1.05), z: JAR_Z - 2.15 }));
/** Fireflies sit on the last bones of the tail. */
const PERCHES: [string, number][] = [['tail5', 0.13], ['tail4', 0.05], ['tail3', 0.02], ['tail5', 0.03], ['tail4', 0.12], ['tail3', 0.1]];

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
  private catBlink = 2600;
  private size = 1;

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
      // Black fur needs a soft edge of light to stand out at night.
      glowSoftly(look, '#8fa2ea', look.name === 'M_face' ? 0.45 : 1.2, 0.6, look.name === 'M_face');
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
        look.color.set('#efcdc0');
        likeSkin(look);
      } else if (look.name === 'K_hair') {
        look.color.setRGB(1.62, 1.32, 1.1);
        look.normalScale.set(0.45, 0.45);
        likeHair(look);
      }
      else if (look.name !== 'K_cloth') glowSoftly(look, '#ffffff', 0, 0.35);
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

  /** Sends Marley to a jar. Returns how long until it is knocked over. */
  knock(column: number): number {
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
    let { height, heading } = moment;
    if (moment.kind === 'leap') {
      // Crouch, spring, stretch out, and land on the front paws first.
      const t = moment.progress;
      const crouch = Math.max(0, 1 - Math.abs(t - 0.08) / 0.13);
      const land = Math.max(0, 1 - Math.abs(t - 0.88) / 0.15);
      goal.set('crouch', crouch).set('land', land).set('leap', Math.max(0, 1 - crouch - land));
    } else if (moment.kind === 'walk') {
      const step = (moment.walked / 0.62) % 4;
      const whole = Math.floor(step);
      goal.set(`walk${whole}`, 1 - (step - whole)).set(`walk${(whole + 1) % 4}`, step - whole);
      height += Math.abs(Math.sin(step * Math.PI)) * 0.03;
    } else if (moment.kind === 'swat') {
      goal.set('swat', 1);
    } else if (mood === 'worried') {
      goal.set('worried', 1);
      heading = 1.15;
      this.route.goHome(time);
    } else if (mood === 'yawn') goal.set('sleep', 1);
    else goal.set('sit', 1);

    // Poses melt into each other. Fast moves melt faster.
    const melt = 1 - Math.exp(-dt / (moment.kind === 'rest' ? 130 : moment.kind === 'walk' ? 70 : 32));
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
    // Sitting, the back feet rest beside the front ones, so shoes have room.
    const sitting = weights.get('sit') ?? 0;
    lean('thighL', 0, 0, SPLAY * sitting);
    lean('thighR', 0, 0, -SPLAY * sitting);
    const quick = mood === 'happy' ? 2.2 : 1;
    for (let i = 1; i < 6; i++) lean(`tail${i}`, 0, 0, Math.sin((time / 620) * quick - i * 0.55) * 0.09 * (mood === 'worried' ? 0.35 : 1));
    lean('chest', Math.sin(time / 850) * 0.014, 0, 0);
    this.gaze += ((still && mood === 'idle' && Math.sin(time / 2700) > 0.4 ? 0.45 : 0) - this.gaze) * Math.min(1, dt / 300);
    if (mood !== 'worried') lean('head', mood === 'pet' ? Math.sin(this.elapsed / 150) * 0.1 : 0, this.gaze, mood === 'pet' ? Math.sin(this.elapsed / 210) * 0.16 : 0);
    const flick = Math.max(0, Math.sin(time / 1900) - 0.985) * 30;
    lean('earL', 0, 0, flick * Math.sin(time / 28));
    this.catBlink -= dt;
    if (this.catBlink < -190) this.catBlink = 2300 + ((time * 11) % 3100);
    const shut = mood === 'yawn' && moment.kind === 'rest' ? 1 : mood === 'pet' ? 0.75 : this.catBlink < 0 ? Math.sin((-this.catBlink / 190) * Math.PI) : 0;
    for (const mesh of this.marley.meshes) {
      const at = mesh.morphTargetDictionary?.shut;
      if (at !== undefined && mesh.morphTargetInfluences) mesh.morphTargetInfluences[at] = shut;
    }

    if (moment.kind === 'rest' && (mood === 'happy' || mood === 'wow')) height = Math.abs(Math.sin(this.elapsed / 210)) * 0.55 * Math.max(0, 1 - this.elapsed / 2600);
    const turnBy = Math.atan2(Math.sin(heading - this.yaw), Math.cos(heading - this.yaw));
    this.yaw += turnBy * (1 - Math.exp(-dt / (moment.kind === 'rest' ? 160 : 55)));
    const near = Math.min(1, Math.max(0, (moment.position.z + 2) / 9));
    const size = CAT_SCALE * (1 - 0.16 * near) * this.size;
    // A smaller cat steps closer to the jars, so the paw still reaches them.
    const reach = (1 - this.size) * Math.min(1, Math.max(0, moment.position.z / (JAR_Z - 2.15)));
    const x = moment.position.x + this.aside + reach * 1.05;
    const z = moment.position.z + reach * 2.15;
    root.scale.setScalar(size);
    root.rotation.y = this.yaw;
    const shiver = mood === 'worried' && still ? Math.sin(time / 45) * 0.018 : 0;
    this.aside += ((mood === 'worried' && still ? -1.15 : 0) - this.aside) * (1 - Math.exp(-dt / 170));
    root.position.set(x + shiver, height, z);
    this.contact.position.set(x, 0.02, z);
    this.contact.rotation.y = this.yaw;
    this.contact.scale.setScalar(size * (1 + height * 0.12));
    this.contact.material.opacity = 1 / (1 + height * 1.4);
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
    this.kaitlyn.root.position.y = this.size * (-1.05 * SCALE + (mood === 'happy' ? Math.abs(Math.sin(this.elapsed / 190)) * 0.25 * Math.max(0, 1 - this.elapsed / 3000) : 0));
  }
}

/** Adds light to a material's own shading. `code` changes `outgoingLight`. */
function addLight(look: MeshStandardMaterial, name: string, code: string, varyings = ''): void {
  look.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('void main() {', `${varyings}\nvoid main() {`).replace('#include <opaque_fragment>', `${code}\n#include <opaque_fragment>`);
  };
  look.customProgramCacheKey = () => name;
}

/** Light sinks into skin and comes out red: shadows get a warm, soft edge and never turn gray. */
function likeSkin(look: MeshStandardMaterial): void {
  addLight(look, 'skin', `
    vec3 toEye = normalize(vViewPosition);
    float edge = pow(1.0 - clamp(dot(toEye, normal), 0.0, 1.0), 3.0);
    // The room light is even, so nose, cheeks and chin need a little extra shape from above.
    float above = dot(normal, normalize(vec3(-0.35, 0.80, 0.50)));
    outgoingLight *= mix(vec3(0.70, 0.63, 0.62), vec3(1.10, 1.08, 1.06), smoothstep(-0.35, 0.75, above));
    outgoingLight += vec3(1.0, 0.86, 0.74) * pow(max(0.0, dot(normal, normalize(normalize(vec3(-0.45, 0.75, 0.55)) + toEye))), 26.0) * 0.075;
    outgoingLight += diffuseColor.rgb * (vec3(0.09, 0.08, 0.085) + vec3(0.50, 0.30, 0.24) * edge);
    #if NUM_DIR_LIGHTS > 0
      float facing = dot(normal, directionalLights[0].direction);
      outgoingLight += diffuseColor.rgb * vec3(0.40, 0.12, 0.08) * exp(-pow(facing * 2.6 - 0.15, 2.0)) * 0.30;
    #endif
  `);
}

/** Hair shines in a band across the strands, which slides along as the head turns. */
function likeHair(look: MeshStandardMaterial): void {
  addLight(look, 'hair', `
    vec3 toEye = normalize(vViewPosition);
    float edge = pow(1.0 - clamp(dot(toEye, normal), 0.0, 1.0), 3.0);
    vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition);
    vec2 ux = dFdx(vMapUv), uy = dFdy(vMapUv);
    vec3 along = (py * ux.x - px * uy.x) * sign(ux.x * uy.y - ux.y * uy.x);
    along = normalize(along - normal * dot(along, normal) + vec3(1e-6));
    vec3 gloss = vec3(0.0);
    #if NUM_DIR_LIGHTS > 0
      vec3 middle = normalize(directionalLights[0].direction + toEye);
      float a = dot(normalize(along + normal * 0.12), middle), b = dot(normalize(along - normal * 0.10), middle);
      gloss = vec3(1.0, 0.74, 0.52) * pow(max(0.0, 1.0 - a * a), 28.0) * 0.035 + diffuseColor.rgb * pow(max(0.0, 1.0 - b * b), 9.0) * 0.6;
    #endif
    float strand = 0.35 + 2.2 * dot(diffuseColor.rgb, vec3(0.6, 0.3, 0.1));
    outgoingLight += diffuseColor.rgb * (0.62 + 0.7 * edge) + gloss * min(1.0, strand);
  `);
}

/** Skin and hair let some light through, so they never go flat black in shadow and get a warm edge. */
function glowSoftly(look: MeshStandardMaterial, edge: string, strength: number, own: number, fades = false): void {
  const c = new Color(edge).multiplyScalar(strength);
  look.onBeforeCompile = (shader) => {
    // The face picture melts into plain black fur where the head turns away.
    if (fades) shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.rgb = mix(vec3(0.0150, 0.0143, 0.0136), diffuseColor.rgb, vColor.r);');
    if (fades) {
      // Wet, glassy eyes: they catch every light in the room, and glow a little by themselves.
      shader.vertexShader = shader.vertexShader.replace('void main() {', 'varying vec3 vFace;\nvoid main() {').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFace = position;');
      shader.fragmentShader = shader.fragmentShader
        .replace('void main() {', 'varying vec3 vFace;\nvoid main() {')
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
          float wet = step(0.5, vFace.z) * (1.0 - smoothstep(0.058, 0.070, distance(vec2(abs(vFace.x), vFace.y), vec2(0.135, 1.236))));
          roughnessFactor = mix(roughnessFactor, 0.05, wet);`)
        .replace('#include <opaque_fragment>', 'outgoingLight += diffuseColor.rgb * wet * 0.45;\n#include <opaque_fragment>');
    }
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `float side = pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 3.0);
       outgoingLight += diffuseColor.rgb * (${own.toFixed(3)} + vec3(${c.r.toFixed(3)}, ${c.g.toFixed(3)}, ${c.b.toFixed(3)}) * side * 2.0);
       #include <opaque_fragment>`,
    );
  };
  look.customProgramCacheKey = () => `soft${edge}${strength}${own}${fades}`;
}
