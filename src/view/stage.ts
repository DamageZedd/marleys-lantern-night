import {
  ACESFilmicToneMapping,
  Color,
  DirectionalLight,
  HemisphereLight,
  Object3D,
  PCFShadowMap,
  PerspectiveCamera,
  PMREMGenerator,
  PointLight,
  Raycaster,
  Scene,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import { panBy, WHOLE, zoomAt } from './zoom.ts';
import type { Zoom } from './zoom.ts';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

/** A closer look at one thing. `lower` is the share of the screen that a panel covers from below. */
export interface Focus {
  at: [number, number, number];
  distance: number;
  yaw: number;
  lower: number;
  /** Stay where the finger turned it, instead of drifting back. */
  hold?: boolean;
}

export type Hit = { column: number } | 'marley' | 'kaitlyn' | 'town' | null;

/** The point the camera looks at, and how steeply it looks down. */
const LOOK = new Vector3(0, 1.6, 0.6);
const PITCH = (45 * Math.PI) / 180;
const FOV = 26;
/** Points that must always be on screen: the tray corners, the jars, and the tops of the heads. */
export const FRAME: [number, number, number][] = [
  [-5.75, 0, 0], [5.75, 0, 0], [-4.7, 0, 10.4], [4.7, 0, 10.4], [-4.6, 7.4, -7], [4.6, 7.4, -7],
];
const TAP_SLOP_PX = 14;
/** How far the village turns when a finger crosses the whole screen, in radians. */
const TURN_PER_SCREEN = 3.6;
/** Two fingers turn the village only once they clearly twist. */
const TWIST_SLOP = 0.2;
/** How far a finger can swing the camera around the table and up or down, in radians. */
const MAX_YAW = 0.42;
const MAX_PITCH = 0.16;
const SLOW_FRAME_MS = 24;
/** A finger that rests this long is only looking, so lifting it is not a tap. */
const PEEK_MS = 450;

export interface Swing {
  yaw: number;
  pitch: number;
}

/** Swings the camera along with a finger that moved by `dx` and `dy` pixels. */
export function swing(from: Swing, dx: number, dy: number): Swing {
  const within = (v: number, most: number): number => Math.max(-most, Math.min(most, v));
  return { yaw: within(from.yaw - dx * 0.004, MAX_YAW), pitch: within(from.pitch + dy * 0.002, MAX_PITCH) };
}

export interface Fit {
  distance: number;
  /** Share of the screen height the scene moves down (+) or up (-), to sit between the title and the phone's bar. */
  shift: number;
}

export function placeCamera(camera: PerspectiveCamera, fit: Fit, aspect: number, yaw = 0, pitch = 0, zoom: Zoom = WHOLE): void {
  const p = PITCH + pitch;
  camera.fov = FOV;
  camera.aspect = aspect;
  camera.near = 5;
  camera.far = 160;
  camera.position.set(
    LOOK.x + Math.sin(yaw) * Math.cos(p) * fit.distance,
    LOOK.y + Math.sin(p) * fit.distance,
    LOOK.z + Math.cos(yaw) * Math.cos(p) * fit.distance,
  );
  camera.lookAt(LOOK);
  const room = 0.5 - 0.5 / zoom.scale;
  camera.setViewOffset(aspect, 1, (room + zoom.x) * aspect, room + zoom.y - fit.shift, aspect / zoom.scale, 1 / zoom.scale);
  camera.updateMatrixWorld();
}

/** Moves the camera back until everything fits between the `top` and `bottom` margins, in pixels. */
export function fitCamera(width: number, height: number, top = 0, bottom = 0): Fit {
  const camera = new PerspectiveCamera();
  const v = new Vector3();
  for (let distance = 24; distance < 90; distance += 0.4) {
    placeCamera(camera, { distance, shift: 0 }, width / height);
    let low = Infinity;
    let high = -Infinity;
    let wide = 0;
    for (const p of FRAME) {
      v.set(...p).project(camera);
      low = Math.min(low, v.y);
      high = Math.max(high, v.y);
      wide = Math.max(wide, Math.abs(v.x));
    }
    const room = 2 * (1 - (top + bottom) / height);
    if (wide <= 0.985 && high - low <= room * 0.99) {
      // Center what is seen between the two margins.
      const middle = (1 - (2 * top) / height + (-1 + (2 * bottom) / height)) / 2;
      return { distance, shift: ((low + high) / 2 - middle) / 2 };
    }
  }
  return { distance: 90, shift: 0 };
}

function inset(side: 'top' | 'bottom'): number {
  return parseFloat(getComputedStyle(document.body).getPropertyValue(`padding-${side}`)) || 0;
}

/** Owns the renderer, camera, lights, and touch input. */
export class Stage {
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera();
  reducedMotion = false;
  /** Called when a finger rests on something, and with null when it leaves. */
  onHold: (hit: Hit) => void = () => {};
  /** Called for a tap, with what was hit and where on the screen. */
  onTap: (hit: Hit, x: number, y: number) => void = () => {};
  private renderer: WebGLRenderer;
  private canvas: HTMLCanvasElement;
  private fit: Fit = { distance: 40, shift: 0 };
  private targets: Object3D[] = [];
  private pointers = new Map<number, { x: number; y: number; lastX: number; lastY: number; hit: Hit; board: boolean; dragged: boolean; at: number }>();
  private swung: Swing = { yaw: 0, pitch: 0 };
  private time = 0;
  private slowFor = 0;
  private averageFrame = 16;
  private shakeFor = 0;
  private zoom: Zoom = WHOLE;
  private pinch: { far: number; x: number; y: number; angle: number; twist: number } | null = null;
  private focus: Focus | null = null;
  private near = { share: 0, at: new Vector3(), distance: 30, yaw: 0, lower: 0, spin: 0 };
  /** The village on its tray. Only a finger that starts here turns it; anywhere else swings the camera. */
  board: Object3D | null = null;
  /** Called while a finger turns the village, with the angle in radians, and with null when it lets go. */
  onTurn: (by: number | null) => void = () => {};
  /** Called when the player zooms in or out. */
  onZoom: (scale: number) => void = () => {};
  private frames = 0;
  /** Shadows are slow to draw, so they move every second frame, or every fourth on a slow phone. */
  private shadowEvery = 2;
  private hemisphere = new HemisphereLight('#a9b6ff', '#5a3c28', 0.9);
  private key = new DirectionalLight('#ffd7a3', 2.3);
  private moon = new DirectionalLight('#7f9bff', 1.1);
  private warmth = new PointLight('#ffb35c', 0, 22, 1.6);

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.autoUpdate = false; // see draw()
    renderer.shadowMap.type = PCFShadowMap;
    this.renderer = renderer;
    const { scene } = this;
    scene.background = new Color('#17121f');
    const blur = new PMREMGenerator(renderer);
    scene.environment = blur.fromScene(new RoomEnvironment(), 0.05).texture;
    scene.environmentIntensity = 0.22;
    blur.dispose();

    this.key.position.set(-9, 17, 13);
    this.key.castShadow = true;
    this.key.shadow.mapSize.set(1536, 1536);
    this.key.shadow.radius = 5;
    this.key.shadow.bias = -0.0006;
    this.key.shadow.normalBias = 0.05;
    Object.assign(this.key.shadow.camera, { left: -11, right: 11, top: 12, bottom: -11, near: 4, far: 45 });
    this.moon.position.set(12, 9, -9);
    this.warmth.position.set(0, 3.2, 0.5);
    scene.add(this.hemisphere, this.key, this.key.target, this.moon, this.warmth);

    const resize = (): void => {
      const { innerWidth: w, innerHeight: h } = window;
      renderer.setSize(w, h, false);
      this.fit = fitCamera(w, h, inset('top') + Math.min(w * 0.32, h * 0.155), inset('bottom') + 8);
    };
    window.addEventListener('resize', resize);
    resize();
    this.listen();
  }

  addTarget(object: Object3D, hit: Hit): void {
    object.userData.hit = hit;
    this.targets.push(object);
  }

  setZoom(zoom: Zoom): void {
    this.zoom = zoom;
    this.onZoom(zoom.scale);
  }

  showAll(): void {
    this.setZoom(WHOLE);
  }

  get focused(): boolean {
    return this.focus !== null;
  }

  /** Moves in on something, or back to the whole table with null. A finger then turns the view around it. */
  setFocus(focus: Focus | null): void {
    if (focus && !this.focus) {
      this.showAll();
      if (this.near.share < 0.01) Object.assign(this.near, { at: new Vector3(...focus.at), distance: focus.distance, yaw: focus.yaw, lower: focus.lower, spin: 0 });
    }
    this.focus = focus;
  }

  /** The village lights up the whole room as it wakes. `share` runs from 0 to 1. */
  setGlow(share: number): void {
    this.warmth.intensity = 10 + share * 38;
    this.key.intensity = 1.7 + share * 0.6;
    this.hemisphere.intensity = 0.75 + share * 0.25;
  }

  shake(): void {
    this.shakeFor = 260;
  }

  /** Where a point in the scene is on the screen, in CSS pixels. */
  toScreen(point: Vector3): { x: number; y: number } {
    const p = point.clone().project(this.camera);
    return { x: ((p.x + 1) / 2) * window.innerWidth, y: ((1 - p.y) / 2) * window.innerHeight };
  }

  /** Paints a color behind everything, or the usual darkness with null. */
  setSky(color: string | null): void {
    this.scene.background = new Color(color ?? '#17121f');
  }

  /** Draws the scene now and hands it over. It must be used before the next frame. */
  picture(): { canvas: HTMLCanvasElement; ratio: number } {
    this.renderer.shadowMap.needsUpdate = true;
    this.renderer.render(this.scene, this.camera);
    return { canvas: this.canvas, ratio: this.canvas.width / window.innerWidth };
  }

  start(frame: (dtMs: number) => void): void {
    let last = performance.now();
    if (import.meta.env?.DEV) {
      // Lets a browser console skip ahead: skip(1000)
      Object.assign(window, {
        skip: (ms: number) => {
          for (let t = 0; t < ms; t += 16) frame(16);
          this.moveCamera(0);
          this.draw();
        },
        view: (yaw: number, pitch: number) => {
          placeCamera(this.camera, this.fit, window.innerWidth / window.innerHeight, yaw, pitch);
          this.renderer.render(this.scene, this.camera);
        },
        snapshot: (size: number, look: (camera: PerspectiveCamera) => void, sky: string): string => {
          const { renderer: r, scene } = this;
          const old = { ratio: r.getPixelRatio(), sky: scene.background };
          const camera = new PerspectiveCamera(26, 1, 0.5, 160);
          look(camera);
          scene.background = new Color(sky);
          r.setPixelRatio(1);
          r.setSize(size, size, false);
          r.shadowMap.needsUpdate = true;
          r.render(scene, camera);
          const picture = this.canvas.toDataURL('image/webp', 0.9);
          scene.background = old.sky;
          r.setPixelRatio(old.ratio);
          r.setSize(window.innerWidth, window.innerHeight, false);
          return picture;
        },
        info: () => ({ ...this.renderer.info.render, ...this.renderer.info.memory }),
      });
    }
    this.renderer.setAnimationLoop((now) => {
      const dt = Math.max(0, now - last);
      last = now;
      this.adaptQuality(dt);
      this.moveCamera(Math.min(dt, 50));
      frame(dt);
      this.draw();
    });
  }

  private draw(): void {
    if (this.frames++ % this.shadowEvery === 0) this.renderer.shadowMap.needsUpdate = true;
    this.renderer.render(this.scene, this.camera);
  }

  private listen(): void {
    const { canvas, pointers } = this;
    canvas.addEventListener('pointerdown', (e) => {
      const { hit, board } = this.pick(e.clientX, e.clientY);
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, lastX: e.clientX, lastY: e.clientY, hit, board, dragged: false, at: e.timeStamp });
      if (pointers.size === 1) this.onHold(hit);
      else {
        // Two fingers pinch. They never tap.
        for (const p of pointers.values()) p.dragged = true;
        this.pinch = null;
        this.onHold(null);
      }
    });
    canvas.addEventListener('pointermove', (e) => {
      const p = pointers.get(e.pointerId);
      if (!p) return;
      const dx = e.clientX - p.x;
      const dy = e.clientY - p.y;
      if (!p.dragged && Math.hypot(dx, dy) < TAP_SLOP_PX) return;
      if (!p.dragged) this.onHold(null);
      p.dragged = true;
      const px = { x: e.clientX - p.lastX, y: e.clientY - p.lastY };
      const moved = { x: px.x / window.innerWidth, y: px.y / window.innerHeight };
      p.lastX = e.clientX;
      p.lastY = e.clientY;
      if (this.focus) {
        this.near.spin -= moved.x * 4.5;
        return;
      }
      if (pointers.size > 1) {
        const [a, b] = [...pointers.values()];
        const angle = Math.atan2(b.lastY - a.lastY, b.lastX - a.lastX);
        const now = { far: Math.hypot(a.lastX - b.lastX, a.lastY - b.lastY), x: (a.lastX + b.lastX) / 2 / window.innerWidth, y: (a.lastY + b.lastY) / 2 / window.innerHeight };
        if (this.pinch) this.setZoom(panBy(zoomAt(this.zoom, now.far / Math.max(1, this.pinch.far), now.x, now.y), now.x - this.pinch.x, now.y - this.pinch.y));
        // Fingers moving clockwise turn the village clockwise.
        const by = this.pinch ? Math.atan2(Math.sin(this.pinch.angle - angle), Math.cos(this.pinch.angle - angle)) : 0;
        const twist = (this.pinch?.twist ?? 0) + by;
        if (Math.abs(twist) > TWIST_SLOP && a.board && b.board) this.onTurn(by);
        this.pinch = { ...now, angle, twist: Math.abs(this.pinch?.twist ?? 0) > TWIST_SLOP ? this.pinch!.twist : twist };
        return;
      }
      if (this.zoom.scale > 1.02) {
        this.setZoom(panBy(this.zoom, moved.x, moved.y));
        return;
      }
      if (p.board) this.onTurn(moved.x * TURN_PER_SCREEN);
      else this.swung = swing(this.swung, px.x, px.y);
    });
    const end = (e: PointerEvent, tapped: boolean): void => {
      const p = pointers.get(e.pointerId);
      pointers.delete(e.pointerId);
      this.pinch = null;
      if (pointers.size === 0) this.onTurn(null);
      if (!p || p.dragged) return;
      this.onHold(null);
      if (tapped && e.timeStamp - p.at < PEEK_MS) this.onTap(p.hit, p.x, p.y);
    };
    canvas.addEventListener('pointerup', (e) => end(e, true));
    canvas.addEventListener('pointercancel', (e) => end(e, false));
    // A mouse wheel zooms too, for playing on a computer.
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      if (this.focus) return;
      this.setZoom(zoomAt(this.zoom, Math.exp(-e.deltaY / 500), e.clientX / window.innerWidth, e.clientY / window.innerHeight));
    }, { passive: false });
  }

  /** What is under a point of the screen, and whether that is the board. */
  private pick(x: number, y: number): { hit: Hit; board: boolean } {
    const ray = new Raycaster();
    ray.setFromCamera(new Vector2((x / window.innerWidth) * 2 - 1, 1 - (y / window.innerHeight) * 2), this.camera);
    const [first] = ray.intersectObjects(this.targets, false);
    const [board] = this.board ? ray.intersectObject(this.board, false) : [];
    return { hit: first ? (first.object.userData.hit as Hit) : null, board: board !== undefined && (!first || board.distance < first.distance) };
  }

  private moveCamera(dt: number): void {
    this.time += dt;
    if (![...this.pointers.values()].some((p) => p.dragged && !p.board && this.zoom.scale <= 1.02)) {
      const ease = Math.exp(-dt / 220);
      this.swung = { yaw: this.swung.yaw * ease, pitch: this.swung.pitch * ease };
    }
    this.shakeFor = Math.max(0, this.shakeFor - dt);
    const calm = this.reducedMotion ? 0 : 1;
    const jolt = calm * (this.shakeFor / 260) * Math.sin(this.time / 14) * 0.006;
    placeCamera(
      this.camera,
      this.fit,
      window.innerWidth / window.innerHeight,
      this.swung.yaw + calm * Math.sin(this.time / 3800) * 0.045 + jolt,
      this.swung.pitch + calm * Math.sin(this.time / 5300) * 0.012,
      this.zoom,
    );
    this.moveCloser(dt);
  }

  private moveCloser(dt: number): void {
    const { near, focus, camera } = this;
    const ease = 1 - Math.exp(-dt / (this.reducedMotion ? 40 : 190));
    near.share += ((focus ? 1 : 0) - near.share) * ease;
    if (!focus && near.share < 0.002) {
      near.share = 0;
      return;
    }
    if (focus) {
      near.at.lerp(new Vector3(...focus.at), ease);
      near.distance += (focus.distance - near.distance) * ease;
      near.yaw += (focus.yaw - near.yaw) * ease;
      near.lower += (focus.lower - near.lower) * ease;
      if (!focus.hold && ![...this.pointers.values()].some((p) => p.dragged)) near.spin *= Math.exp(-dt / 1600);
    }
    const s = near.share * near.share * (3 - 2 * near.share);
    const yaw = near.yaw + near.spin;
    const tilt = 0.20;
    const spot = new Vector3(Math.sin(yaw) * Math.cos(tilt), Math.sin(tilt), Math.cos(yaw) * Math.cos(tilt)).multiplyScalar(near.distance).add(near.at);
    camera.position.lerp(spot, s);
    camera.lookAt(LOOK.clone().lerp(near.at, s));
    const aspect = window.innerWidth / window.innerHeight;
    camera.setViewOffset(aspect, 1, 0, -(this.fit.shift * (1 - s) - (near.lower / 2) * s), aspect, 1);
    camera.updateMatrixWorld();
  }

  /** Called when the phone cannot keep up, before the picture gets coarser. */
  onSlow: () => boolean = () => false;

  /** Lowers the detail, one step at a time, if the phone cannot keep up. */
  private adaptQuality(dt: number): void {
    if (dt > 200) return;
    this.averageFrame += (dt - this.averageFrame) * 0.05;
    this.slowFor = this.averageFrame > SLOW_FRAME_MS ? this.slowFor + dt : 0;
    if (this.slowFor < 2000) return;
    this.slowFor = 0;
    if (this.onSlow()) return;
    if (this.renderer.getPixelRatio() > 1.25) this.renderer.setPixelRatio(1.25);
    else this.shadowEvery = 4;
  }
}
