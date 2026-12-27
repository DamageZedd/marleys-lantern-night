import { Group, Mesh, MeshStandardMaterial } from 'three';
import type { Scene } from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const DROP_MS = 420;
const SHAKE_MS = 900;
const POP_MS = 900;
const GRAVITY = 26;

/** The gift box that drops onto the table, shakes, and pops open. */
export class Gift {
  private root = new Group();
  private lid: Mesh | null = null;
  private time = Infinity;
  private popped: (() => void) | null = null;
  private landed: (() => void) | null = null;
  /** The box sits on the table and wiggles until someone unwraps it. */
  private waiting = false;
  private waited = 0;

  constructor(scene: Scene, at: { x: number; z: number }) {
    this.root.position.set(at.x, 0, at.z);
    this.root.rotation.y = 0.35;
    this.root.visible = false;
    scene.add(this.root);
    void new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('models/gift.glb').then(({ scene: model }) => {
      model.traverse((o) => {
        if (!(o instanceof Mesh)) return;
        const look = o.material as MeshStandardMaterial;
        look.roughness = look.name === 'W_shine' ? 0.25 : 0.7;
        look.envMapIntensity = 1.2;
        look.transparent = true;
        o.renderOrder = 8;
        o.castShadow = o.receiveShadow = true;
      });
      this.root.add(model);
      this.lid = (model.getObjectByName('gift_lid') as Mesh | undefined) ?? null;
      this.root.scale.setScalar(2.1);
    }).catch(() => {}); // Without the model the prize still shows.
  }

  /** Plays the whole opening. `onPop` runs when the lid flies off. */
  open(onLand: () => void, onPop: () => void): void {
    this.time = 0;
    this.landed = onLand;
    this.popped = onPop;
    this.root.visible = true;
  }

  /** Drops a box that waits to be opened. */
  wrap(onLand: () => void): void {
    this.open(onLand, () => {});
    this.popped = null;
    this.waiting = true;
    this.waited = 0;
  }

  /** Opens a waiting box. */
  unwrap(onPop: () => void): void {
    this.waiting = false;
    this.time = Math.max(this.time, DROP_MS + 180);
    this.popped = onPop;
  }

  hide(): void {
    this.waiting = false;
    this.time = Infinity;
    this.root.visible = false;
    this.landed = this.popped = null;
  }

  update(dt: number): void {
    if (this.time === Infinity) return;
    this.time += Math.min(dt, 50);
    if (this.waiting && this.time > DROP_MS + 600) {
      this.time = DROP_MS + 600;
      this.waited += Math.min(dt, 50);
      const wiggle = Math.max(0, Math.sin(this.waited / 420)) ** 4;
      this.root.position.y = wiggle * 0.12;
      this.root.rotation.z = Math.sin(this.waited / 32) * 0.05 * wiggle;
      return;
    }
    const { root, lid, time } = this;
    const drop = Math.min(1, time / DROP_MS);
    root.position.y = (1 - drop * drop) * 9;
    const squash = time > DROP_MS ? Math.exp(-(time - DROP_MS) / 110) * Math.cos((time - DROP_MS) / 38) * 0.16 : 0;
    const shaking = time > DROP_MS + 180 && time < DROP_MS + SHAKE_MS;
    const eager = shaking ? (time - DROP_MS) / SHAKE_MS : 0;
    root.scale.set(2.1 * (1 + squash * 0.6), 2.1 * (1 - squash + eager * 0.06 * Math.sin(time / 30)), 2.1 * (1 + squash * 0.6));
    root.rotation.z = Math.sin(time / 34) * 0.07 * eager;
    if (time > DROP_MS && this.landed) {
      this.landed();
      this.landed = null;
    }
    const t = (time - DROP_MS - SHAKE_MS) / 1000;
    if (lid) {
      lid.position.set(t > 0 ? t * 1.6 : 0, t > 0 ? Math.max(-0.6, t * 5.2 - (GRAVITY / 2.1 / 2) * t * t) : 0, t > 0 ? -t * 0.9 : 0);
      lid.rotation.set(t > 0 ? -t * 5 : 0, 0, t > 0 ? -t * 3.4 : 0);
      lid.visible = t < POP_MS / 1000;
    }
    if (t > 0 && this.popped) {
      this.popped();
      this.popped = null;
    }
  }
}
