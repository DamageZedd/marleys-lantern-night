import { Object3D, PerspectiveCamera, Raycaster, Scene, Vector2, Vector3, WebGLRenderer } from 'three';

export type Hit = { column: number } | 'marley' | 'kaitlyn' | null;

export interface CameraFit {
  fov: number;
  distance: number;
  /** Share of the screen height that the scene moves up, to clear the phone's navigation bar. */
  lift: number;
}

/** The scene is laid out in these picture pixels. */
export const STAGE = { width: 1449, height: 2900 };
const UNIT = 100;
const DISTANCE = 60;
const TAP_SLOP_PX = 12;
/** Small enough that the painted sides always face the camera. */
const MAX_YAW = 0.11;
const MAX_PITCH = 0.06;
const SLOW_FRAME_MS = 22;

/** Where a picture pixel sits in 3D at a given depth, so that it looks right from the front. */
export function at(x: number, y: number, z: number, target = new Vector3()): Vector3 {
  const shrink = (DISTANCE - z) / DISTANCE;
  return target.set(((x - STAGE.width / 2) / UNIT) * shrink, (-(y - STAGE.height / 2) / UNIT) * shrink, z);
}

/** Fits the scene to the screen, above a bar of `inset` pixels at the bottom. */
export function fitCamera(width: number, height: number, inset = 0): CameraFit {
  const free = height / (height - inset);
  const tall = Math.max(((STAGE.height - 60) / UNIT) * free, (STAGE.width - 60) / UNIT / (width / height));
  return { fov: (2 * Math.atan(tall / 2 / DISTANCE) * 180) / Math.PI, distance: DISTANCE, lift: inset / 2 / height };
}

export function placeCamera(camera: PerspectiveCamera, fit: CameraFit, aspect: number, yaw = 0, pitch = 0): void {
  camera.fov = fit.fov;
  camera.aspect = aspect;
  camera.near = 5;
  camera.far = 200;
  camera.position.set(
    Math.sin(yaw) * Math.cos(pitch) * fit.distance,
    Math.sin(pitch) * fit.distance,
    Math.cos(yaw) * Math.cos(pitch) * fit.distance,
  );
  camera.lookAt(0, 0, 0);
  if (fit.lift > 0) camera.setViewOffset(aspect, 1, 0, fit.lift, aspect, 1);
  else camera.clearViewOffset();
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
}

/** The height of the phone's navigation bar, which the page is drawn behind. */
function bottomInset(): number {
  return parseFloat(getComputedStyle(document.body).getPropertyValue('padding-bottom')) || 0;
}

/** Owns the renderer, camera, and touch input. */
export class Stage {
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera();
  reducedMotion = false;
  private renderer: WebGLRenderer;
  private canvas: HTMLCanvasElement;
  private fit: CameraFit = { fov: 28, distance: DISTANCE, lift: 0 };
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
    const resize = () => {
      this.renderer.setSize(window.innerWidth, window.innerHeight, false);
      this.fit = fitCamera(window.innerWidth, window.innerHeight, bottomInset());
    };
    window.addEventListener('resize', resize);
    resize();
    this.listen();
  }

  addTarget(object: Object3D, hit: Hit): void {
    object.userData.hit = hit;
    this.targets.push(object);
  }

  onTap(listener: (hit: Hit) => void): void {
    this.tapListener = listener;
  }

  /** Where a scene pixel is on the screen, in CSS pixels, seen from the front. */
  toScreen(x: number, y: number): { x: number; y: number } {
    const camera = new PerspectiveCamera();
    placeCamera(camera, this.fit, window.innerWidth / window.innerHeight);
    const p = at(x, y, 0).project(camera);
    return { x: ((p.x + 1) / 2) * window.innerWidth, y: ((1 - p.y) / 2) * window.innerHeight };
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
      this.tilt.yaw = Math.max(-MAX_YAW, Math.min(MAX_YAW, -dx * 0.0011));
      this.tilt.pitch = Math.max(-MAX_PITCH, Math.min(MAX_PITCH, dy * 0.0007));
    });
    canvas.addEventListener('pointerup', (e) => {
      const p = pointers.get(e.pointerId);
      pointers.delete(e.pointerId);
      if (p && !p.dragged) this.tapListener(this.pick(e.clientX, e.clientY));
    });
    canvas.addEventListener('pointercancel', (e) => pointers.delete(e.pointerId));
  }

  private pick(x: number, y: number): Hit {
    const ray = new Raycaster();
    ray.setFromCamera(new Vector2((x / window.innerWidth) * 2 - 1, 1 - (y / window.innerHeight) * 2), this.camera);
    const [first] = ray.intersectObjects(this.targets, false);
    return first ? (first.object.userData.hit as Hit) : null;
  }

  private moveCamera(dt: number): void {
    this.time += dt;
    const dragging = [...this.pointers.values()].some((p) => p.dragged);
    if (!dragging) {
      const ease = Math.exp(-dt / 170);
      this.tilt.yaw *= ease;
      this.tilt.pitch *= ease;
    }
    const sway = this.reducedMotion ? 0 : 1;
    const yaw = this.tilt.yaw + Math.sin(this.time / 3600) * 0.022 * sway;
    const pitch = this.tilt.pitch + Math.sin(this.time / 5100) * 0.008 * sway;
    placeCamera(this.camera, this.fit, window.innerWidth / window.innerHeight, yaw, pitch);
  }

  /** Lowers the resolution if the phone cannot keep up for two seconds. */
  private adaptQuality(dt: number): void {
    if (dt > 200) return;
    this.averageFrame += (dt - this.averageFrame) * 0.05;
    this.slowFor = this.averageFrame > SLOW_FRAME_MS ? this.slowFor + dt : 0;
    if (this.slowFor > 2000 && this.renderer.getPixelRatio() > 1.25) this.renderer.setPixelRatio(1.25);
  }
}
