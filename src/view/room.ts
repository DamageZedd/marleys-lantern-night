import { AdditiveBlending, BoxGeometry, CanvasTexture, Color, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, PointLight, RepeatWrapping, SRGBColorSpace } from 'three';
import type { Object3D, Scene } from 'three';
import { TABLE_BACK } from './growth.ts';
import { canvas, toTexture, wood } from './paint.ts';
import { glowTexture } from './symbols.ts';

const FLOOR = -6.9;
const HEIGHT = 28;

/** Deep sage wallpaper with little sprigs and paw prints. */
function wallpaper(): CanvasTexture {
  const ink = canvas(256, 256);
  ink.fillStyle = '#71826f';
  ink.fillRect(0, 0, 256, 256);
  const sprig = (x: number, y: number, turn: number): void => {
    ink.save();
    ink.translate(x, y);
    ink.rotate(turn);
    ink.strokeStyle = '#90a088';
    ink.fillStyle = '#90a088';
    ink.lineWidth = 2.4;
    ink.beginPath();
    ink.moveTo(0, 26);
    ink.quadraticCurveTo(4, 0, 0, -24);
    ink.stroke();
    for (const [dy, side] of [[14, 1], [6, -1], [-3, 1], [-11, -1], [-19, 1]]) {
      ink.beginPath();
      ink.ellipse(side * 8, dy - 4, 8, 3.6, -side * 0.7, 0, 7);
      ink.fill();
    }
    ink.fillStyle = '#d6b07a';
    ink.beginPath();
    ink.arc(0, -29, 4, 0, 7);
    ink.fill();
    ink.restore();
  };
  const paw = (x: number, y: number): void => {
    ink.fillStyle = '#829480';
    ink.beginPath();
    ink.ellipse(x, y + 4, 8, 6.5, 0, 0, 7);
    ink.fill();
    for (const [dx, dy] of [[-9, -5], [-3.4, -10], [3.4, -10], [9, -5]]) {
      ink.beginPath();
      ink.ellipse(x + dx, y + dy, 2.9, 3.9, dx * 0.05, 0, 7);
      ink.fill();
    }
  };
  sprig(64, 64, 0.25);
  sprig(192, 192, -0.25);
  paw(192, 64);
  paw(64, 192);
  const texture = toTexture(ink);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  return texture;
}

/** The city at night: a moon, soft clouds, and warm windows across the street. */
function skyline(): CanvasTexture {
  const w = 512;
  const h = 700;
  const ink = canvas(w, h);
  let seed = 11;
  const random = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const sky = ink.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#131b45');
  sky.addColorStop(0.5, '#33407f');
  sky.addColorStop(0.8, '#7a5f96');
  sky.addColorStop(1, '#c98a86');
  ink.fillStyle = sky;
  ink.fillRect(0, 0, w, h);
  for (let i = 0; i < 120; i++) {
    ink.globalAlpha = 0.25 + random() * 0.7;
    ink.fillStyle = '#fff';
    const size = 1 + random() * 1.6;
    ink.fillRect(random() * w, random() * h * 0.55, size, size);
  }
  ink.globalAlpha = 1;
  const halo = ink.createRadialGradient(372, 130, 20, 372, 130, 130);
  halo.addColorStop(0, 'rgba(255,240,200,0.55)');
  halo.addColorStop(1, 'rgba(255,240,200,0)');
  ink.fillStyle = halo;
  ink.fillRect(200, 0, 312, 300);
  ink.fillStyle = '#fff3cf';
  ink.beginPath();
  ink.arc(372, 130, 40, 0, 7);
  ink.fill();
  ink.fillStyle = 'rgba(226,205,160,0.55)';
  for (const [x, y, r] of [[360, 120, 8], [385, 142, 6], [380, 112, 4]]) {
    ink.beginPath();
    ink.arc(x, y, r, 0, 7);
    ink.fill();
  }
  for (const [color, base, tall, glow] of [['#4a4478', 430, 120, 0.35], ['#2f2d58', 500, 170, 0.6], ['#1d1c3c', 590, 190, 1]] as const) {
    for (let x = -20; x < w; ) {
      const wide = 46 + random() * 58;
      const top = base - random() * tall;
      ink.fillStyle = color;
      ink.fillRect(x, top, wide, h - top);
      if (random() > 0.55) {
        ink.beginPath();
        ink.moveTo(x - 4, top);
        ink.lineTo(x + wide / 2, top - 26);
        ink.lineTo(x + wide + 4, top);
        ink.fill();
      } else ink.fillRect(x + wide * 0.65, top - 18, 9, 20);
      for (let wy = top + 14; wy < h - 14; wy += 24) for (let wx = x + 9; wx < x + wide - 12; wx += 17) {
        if (random() > 0.48) continue;
        ink.globalAlpha = glow * (0.55 + random() * 0.45);
        ink.fillStyle = random() > 0.25 ? '#ffce73' : '#ffe9b8';
        ink.fillRect(wx, wy, 9, 13);
        ink.globalAlpha = 1;
      }
      x += wide + 3;
    }
  }
  return toTexture(ink);
}

const ROUGH: Record<string, number> = { cloth: 0.92, shine: 0.38, gold: 0.3 };

/** Kaitlyn and Marley's apartment in the evening. The furniture is one model; the walls, floor and view are painted here. */
export function room(scene: Scene, furniture: Object3D): (size: number) => void {
  const home = new Group();
  scene.add(home);
  const table = new Mesh(new BoxGeometry(30, 0.6, 22.2), new MeshStandardMaterial({ map: toTexture(wood('#b06a3a', '#4c2611', 7, 21)), roughness: 0.42 }));
  table.position.set(0, -0.3, 5.6);
  table.receiveShadow = true;
  scene.add(table);

  // Cool planks, so the warm table stands out from the floor.
  const planks = toTexture(wood('#6c7a9c', '#38425e', 9, 5), 3);
  const floor = new Mesh(new PlaneGeometry(52.4, 51).rotateX(-Math.PI / 2), new MeshStandardMaterial({ map: planks, roughness: 0.7 }));
  floor.position.set(0, FLOOR, 8);
  home.add(floor);

  const paper = wallpaper();
  const wall = (width: number, x: number, z: number, turn: number): void => {
    const map = paper.clone();
    map.repeat.set(width / 4.4, HEIGHT / 4.4);
    const mesh = new Mesh(new PlaneGeometry(width, HEIGHT), new MeshStandardMaterial({ map, roughness: 1 }));
    mesh.position.set(x, FLOOR + HEIGHT / 2, z);
    mesh.rotation.y = turn;
    home.add(mesh);
  };
  wall(52.4, 0, -17.05, 0);
  wall(51, -26.05, 8, Math.PI / 2);
  wall(51, 26.05, 8, -Math.PI / 2);
  wall(52.4, 0, 33.5, Math.PI);

  const view = new Mesh(new PlaneGeometry(7.7, 10.3), new MeshBasicMaterial({ map: skyline(), color: '#cdd4ff' }));
  view.position.set(6.4, 7.3, -16.98);
  home.add(view);

  furniture.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    const kind = o.name.split('_').pop()!;
    if (kind === 'glow') o.material = new MeshBasicMaterial({ vertexColors: true, color: '#fff2d8' });
    else {
      const look = o.material as MeshStandardMaterial;
      look.roughness = ROUGH[kind] ?? 0.9;
      look.metalness = kind === 'gold' ? 0.7 : 0;
      look.envMapIntensity = kind === 'cloth' ? 0.8 : 1.6;
    }
    o.receiveShadow = kind === 'cloth';
  });
  home.add(furniture);

  // Warm light around every lamp and candle. Only the wall lamp really lights the room; the rest is painted glow.
  const lamp = new PointLight('#ffb765', 48, 26, 1.6);
  lamp.position.set(0.62, 4.6, -14.2);
  scene.add(lamp); // Apart from the furniture: it also lights photos, where the room is hidden.
  const glow = (x: number, y: number, z: number, size: number, color: string, strength: number): void => {
    const halo = new Mesh(new PlaneGeometry(size, size), new MeshBasicMaterial({ map: glowTexture(), color, transparent: true, opacity: strength, blending: AdditiveBlending, depthWrite: false }));
    halo.position.set(x, y, z);
    halo.onBeforeRender = (_r, _s, camera) => halo.quaternion.copy(camera.quaternion);
    home.add(halo);
  };
  glow(0.62, 4.2, -15.3, 7, '#ffb765', 0.38);
  glow(-22.6, 4.8, -3.4, 11, '#ffb765', 0.55);
  for (const [x, y] of [[7.4, 3.4], [7.95, 3.1], [6.95, 2.9]]) glow(x, y, -15.2, 2, '#ffbe5c', 0.6);

  // Fairy lights: along the bookcase and pictures, and around the window.
  const colors = ['#ffcf7a', '#ffb38a', '#ffe6a8', '#ffd9a0'].map((c) => new Color(c));
  const points: [number, number][] = [];
  const swag = (x0: number, x1: number, y: number, drop: number, n: number): void => {
    for (let i = 0; i < n; i++) points.push([x0 + ((x1 - x0) * i) / (n - 1), y - Math.sin((i / (n - 1)) * Math.PI) * drop]);
  };
  swag(-6.2, 1.4, 14.2, 1.1, 10);
  swag(3, 9.8, 12.1, 0.9, 9);
  points.forEach(([x, y], i) => {
    const bulb = new Mesh(new PlaneGeometry(0.26, 0.26), new MeshBasicMaterial({ map: glowTexture(), color: colors[i % 4], transparent: true, depthWrite: false }));
    bulb.position.set(x, y, -15.95);
    home.add(bulb);
    glow(x, y, -15.9, 1.7, '#ffc978', 0.6);
  });

  // The table keeps its size while the room around it changes.
  return (size) => {
    home.scale.setScalar(size);
    home.position.z = TABLE_BACK * (1 - size);
    lamp.position.set(0.62 * size, 4.6 * size, TABLE_BACK + (-14.2 - TABLE_BACK) * size);
  };
}
