import {
  DirectionalLight,
  HemisphereLight,
  Object3D,
  PerspectiveCamera,
  PointLight,
  Raycaster,
  Scene,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import { skyTexture } from './symbols.ts';

export type Hit = { column: number } | 'marley' | null;

export interface CameraFit {
  fov: number;
  distance: number;
}

const FOV = 28;
/** The camera looks slightly down on the town. */
const PITCH = (12 * Math.PI) / 180;
const CENTER = new Vector3(0, 4, 1);
/** The area that must stay on screen, with room above for the buttons. */
const FRAME = { x: 5, bottom: -5, top: 13.2, z: 2 };

const TAP_SLOP_PX = 10;
const MAX_TILT = (15 * Math.PI) / 180;
const SLOW_FRAME_MS = 22;

export function placeCamera(
  camera: PerspectiveCamera,
  fit: CameraFit,
  aspect: number,
  yaw = 0,
  extraPitch = 0,
): void {
  const pitch = PITCH + extraPitch;
  camera.fov = fit.fov;
  camera.aspect = aspect;
  camera.near = 1;
  camera.far = 200;
  camera.position.set(
    CENTER.x + Math.sin(yaw) * Math.cos(pitch) * fit.distance,
    CENTER.y + Math.sin(pitch) * fit.distance,
    CENTER.z + Math.cos(yaw) * Math.cos(pitch) * fit.distance,
  );
  camera.lookAt(CENTER);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
}

/** Moves the camera back until the whole play area fits. */
export function fitCamera(width: number, height: number): CameraFit {
  const camera = new PerspectiveCamera();
  const corners = [-FRAME.x, FRAME.x].flatMap((x) =>
    [FRAME.bottom, FRAME.top].map((y) => new Vector3(x, y, FRAME.z)),
  );
  for (let distance = 20; distance < 120; distance += 0.25) {
    placeCamera(camera, { fov: FOV, distance }, width / height);
    const fits = corners.every((c) => {
      const p = c.clone().project(camera);
      return Math.abs(p.x) <= 0.99 && Math.abs(p.y) <= 0.99;
    });
    if (fits) return { fov: FOV, distance };
  }
  return { fov: FOV, distance: 120 };
}

/** Owns the renderer, camera, lights, and touch input. */
export class Stage {
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera();
  reducedMotion = false;
  private renderer: WebGLRenderer;
  private canvas: HTMLCanvasElement;
  private fit: CameraFit = { fov: FOV, distance: 40 };
  private targets: Object3D[] = [];
  private tapListener: (hit: Hit) => void = () => {};
  private pointers = new Map<number, { x: number; y: number; dragged: boolean }>();
  private tilt = { yaw: 0, pitch: 0 };
  private time = 0;
  private slowFor = 0;
  private averageFrame = 16;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.scene.background = skyTexture();

    this.scene.add(new HemisphereLight('#8fa4ff', '#2a2350', 1.5));
    const moon = new DirectionalLight('#b9c8ff', 1.6);
    moon.position.set(-6, 14, 10);
    this.scene.add(moon);
    const sill = new PointLight('#ffb066', 40, 11, 1.8);
    sill.position.set(0, -1.2, 5.5);
    this.scene.add(sill);

    const resize = () => {
      const { innerWidth: w, innerHeight: h } = window;
      this.renderer.setSize(w, h, false);
      this.fit = fitCamera(w, h);
    };
    window.addEventListener('resize', resize);
    resize();
    this.listen();
  }

  /** Objects that can be tapped carry `userData.hit`. */
  addTarget(object: Object3D, hit: Hit): void {
    object.userData.hit = hit;
    this.targets.push(object);
  }

  onTap(listener: (hit: Hit) => void): void {
    this.tapListener = listener;
  }

  start(frame: (dtMs: number) => void): void {
    let last = performance.now();
    if (import.meta.env?.DEV) {
      // Lets a browser console skip ahead: skip(1000)
      Object.assign(window, {
        skip: (ms: number) => {
          for (let t = 0; t < ms; t += 16) frame(16);
          this.renderer.render(this.scene, this.camera);
        },
      });
    }
    this.renderer.setAnimationLoop((now) => {
      const dt = Math.max(0, now - last);
      last = now;
      this.adaptQuality(dt);
      this.moveCamera(Math.min(dt, 50));
      frame(dt);
      this.renderer.render(this.scene, this.camera);
    });
  }

  private listen(): void {
    const { canvas, pointers } = this;
    canvas.addEventListener('pointerdown', (e) => {
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, dragged: false });
    });
    canvas.addEventListener('pointermove', (e) => {
      const p = pointers.get(e.pointerId);
      if (!p) return;
      const dx = e.clientX - p.x;
      const dy = e.clientY - p.y;
      if (!p.dragged && Math.hypot(dx, dy) < TAP_SLOP_PX) return;
      p.dragged = true;
      const limit = (v: number) => Math.max(-MAX_TILT, Math.min(MAX_TILT, v));
      this.tilt.yaw = limit(-dx * 0.002);
      this.tilt.pitch = limit(dy * 0.002);
    });
    canvas.addEventListener('pointerup', (e) => {
      const p = pointers.get(e.pointerId);
      pointers.delete(e.pointerId);
      if (p && !p.dragged) this.tapListener(this.pick(e.clientX, e.clientY));
    });
    canvas.addEventListener('pointercancel', (e) => pointers.delete(e.pointerId));
  }

  private pick(x: number, y: number): Hit {
    const point = new Vector2((x / window.innerWidth) * 2 - 1, 1 - (y / window.innerHeight) * 2);
    const ray = new Raycaster();
    ray.setFromCamera(point, this.camera);
    const [first] = ray.intersectObjects(this.targets, false);
    return first ? (first.object.userData.hit as Hit) : null;
  }

  private moveCamera(dt: number): void {
    this.time += dt;
    const dragging = [...this.pointers.values()].some((p) => p.dragged);
    if (!dragging) {
      const ease = Math.exp(-dt / 160);
      this.tilt.yaw *= ease;
      this.tilt.pitch *= ease;
    }
    const sway = this.reducedMotion ? 0 : Math.sin(this.time / 4200) * 0.045;
    const aspect = window.innerWidth / window.innerHeight;
    placeCamera(this.camera, this.fit, aspect, this.tilt.yaw + sway, this.tilt.pitch);
  }

  /** Lowers the resolution if the phone cannot keep up for two seconds. */
  private adaptQuality(dt: number): void {
    if (dt > 200) return;
    this.averageFrame += (dt - this.averageFrame) * 0.05;
    this.slowFor = this.averageFrame > SLOW_FRAME_MS ? this.slowFor + dt : 0;
    if (this.slowFor > 2000 && this.renderer.getPixelRatio() > 1.25) {
      this.renderer.setPixelRatio(1.25);
    }
  }
}
