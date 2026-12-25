import {
  AdditiveBlending,
  BoxGeometry,
  Color,
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Scene,
  SphereGeometry,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { copy } from './models.ts';
import type { Models } from './models.ts';
import { canvas, toTexture, wood } from './paint.ts';
import { glowTexture } from './symbols.ts';

/** The cozy dining room at night: table, walls, a window, shelves, and plants. */
export function room(scene: Scene, models: Models): void {
  const box = (w: number, h: number, d: number, look: MeshStandardMaterial, x: number, y: number, z: number, round = 0.08): Mesh => {
    const mesh = new Mesh(new RoundedBoxGeometry(w, h, d, 3, round), look);
    mesh.position.set(x, y, z);
    mesh.receiveShadow = true;
    scene.add(mesh);
    return mesh;
  };

  const top = toTexture(wood('#b06a3a', '#4c2611', 7, 21));
  const table = new Mesh(new BoxGeometry(30, 0.6, 22.2), new MeshStandardMaterial({ map: top, roughness: 0.42 }));
  table.position.set(0, -0.3, 5.6);
  table.receiveShadow = true;
  scene.add(table);

  const wall = new MeshStandardMaterial({ color: '#4d4357', roughness: 1 });
  const back = new Mesh(new PlaneGeometry(60, 40), wall);
  back.position.set(0, 6, -17);
  scene.add(back);
  const floor = new Mesh(new PlaneGeometry(60, 40).rotateX(-Math.PI / 2), new MeshStandardMaterial({ map: toTexture(wood('#5b3a2a', '#24130c', 9, 5), 2), roughness: 0.8 }));
  floor.position.set(0, -6.9, -4);
  scene.add(floor);
  const trim = new MeshStandardMaterial({ color: '#cbb9b0', roughness: 0.7 });
  const oak = new MeshStandardMaterial({ map: toTexture(wood('#8b5a38', '#3c1f10', 4, 9)), roughness: 0.6 });

  // Kaitlyn's chair.
  for (const x of [-4.75, -1.25]) box(0.42, 12.6, 0.42, oak, x, -0.7, -8.9, 0.12);
  for (const y of [1.2, 2.9, 4.6]) box(3.3, 0.85, 0.24, oak, -3, y, -8.9, 0.1);
  box(3.9, 0.4, 3.9, oak, -3, -3.75, -7.1, 0.15);

  // A window with the night outside.
  const night = canvas(256, 384);
  const sky = night.createLinearGradient(0, 0, 0, 384);
  sky.addColorStop(0, '#16224f');
  sky.addColorStop(0.65, '#38508c');
  sky.addColorStop(1, '#5a6796');
  night.fillStyle = sky;
  night.fillRect(0, 0, 256, 384);
  for (let i = 0; i < 70; i++) {
    night.globalAlpha = 0.3 + ((i * 7) % 10) / 14;
    night.fillStyle = '#fff';
    night.fillRect((i * 73) % 256, (i * 41) % 250, 1.6, 1.6);
  }
  night.globalAlpha = 1;
  night.fillStyle = '#fff2cc';
  night.beginPath();
  night.arc(178, 84, 25, 0, 7);
  night.fill();
  night.fillStyle = '#1a2646';
  for (let i = 0; i < 9; i++) {
    night.beginPath();
    night.arc(i * 34, 384 - ((i * 37) % 46), 44, 0, 7);
    night.fill();
  }
  const glass = new Mesh(new PlaneGeometry(6.4, 9), new MeshBasicMaterial({ map: toTexture(night), color: '#c9d2ff' }));
  glass.position.set(6.4, 7.2, -16.8);
  scene.add(glass);
  for (const [w, h, x, y] of [[7.4, 0.6, 6.4, 11.9], [7.8, 0.7, 6.4, 2.4], [0.6, 9.8, 2.95, 7.2], [0.6, 9.8, 9.85, 7.2], [0.22, 9, 6.4, 7.2], [6.4, 0.22, 6.4, 7.4]]) box(w, h, 0.5, trim, x, y, -16.6);
  const drape = new MeshStandardMaterial({ color: '#7c4a55', roughness: 0.95 });
  for (const x of [1.7, 11]) for (let i = 0; i < 5; i++) {
    const fold = new Mesh(new CylinderGeometry(0.34, 0.4, 12, 10), drape);
    fold.position.set(x + i * 0.42 - 0.8, 6.6, -16.1);
    scene.add(fold);
  }

  // Shelves with books, a glowing jar, and a plant.
  const spines = ['#a8574b', '#4f7a8c', '#c99b4a', '#6d8b5a', '#7a5a8c', '#c47a5a'];
  for (const y of [5.2, 9]) {
    box(8, 0.35, 1.6, oak, -6.4, y, -16.2);
    let x = -9.9;
    for (let i = 0; i < 9; i++) {
      const w = 0.34 + ((i * 7) % 4) * 0.07;
      const h = 1.6 + ((i * 5) % 5) * 0.16;
      box(w, h, 1.1, new MeshStandardMaterial({ color: spines[(i + Math.round(y)) % 6], roughness: 0.85 }), x + w / 2, y + 0.18 + h / 2, -16.1, 0.04);
      x += w + 0.05;
    }
  }
  const pot = new MeshStandardMaterial({ color: '#b5613c', roughness: 0.8 });
  for (const [x, y, z, s] of [[-4.2, 5.4, -15.9, 1.5], [9.2, 2.8, -15.4, 1.8], [-9.6, -0.2, -11.5, 3.6]]) {
    const base = new Mesh(new CylinderGeometry(s * 0.36, s * 0.27, s * 0.55, 18), pot);
    base.position.set(x, y + s * 0.27, z);
    const plant = copy(models.tree, s * 1.5);
    plant.position.set(x, y - s * 0.12, z);
    plant.rotation.y = 0.6;
    scene.add(base, plant);
  }

  // Fairy lights along the wall, far away and soft.
  const bulbs = new Group();
  const colors = ['#ffcf7a', '#ff9d8a', '#9fd6ff', '#ffe6a8'];
  for (let i = 0; i < 15; i++) {
    const t = i / 14;
    const x = -13 + t * 26;
    const y = 13.6 - Math.sin(((t * 2) % 1) * Math.PI) * 1.2;
    const color = new Color(colors[i % 4]);
    const bulb = new Mesh(new SphereGeometry(0.16, 10, 8), new MeshBasicMaterial({ color }));
    bulb.position.set(x, y, -15.8);
    const halo = new Mesh(new PlaneGeometry(2.6, 2.6), new MeshBasicMaterial({ map: glowTexture(), color, transparent: true, opacity: 0.55, blending: AdditiveBlending, depthWrite: false }));
    halo.position.set(x, y, -15.6);
    bulbs.add(bulb, halo);
  }
  scene.add(bulbs);
}
