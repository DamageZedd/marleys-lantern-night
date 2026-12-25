import {
  BufferAttribute,
  Material,
  Mesh,
  MeshBasicMaterial,
  MirroredRepeatWrapping,
  PlaneGeometry,
  SRGBColorSpace,
  Texture,
  TextureLoader,
  Vector3,
} from 'three';
import sizes from './art.json';
import { at } from './stage.ts';

export type ArtName = keyof typeof sizes;

export interface Art {
  texture: Texture;
  width: number;
  height: number;
  /** Depth from 0 (far) to 1 (near) at a point given from 0 to 1. */
  depth: (u: number, v: number) => number;
}

const FLAT: ArtName[] = ['branch', 'bug', 'paw', 'jar', 'room'];

async function readDepth(name: string): Promise<Art['depth']> {
  const img = new Image();
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error(`Could not load the depth of ${name}`));
    img.src = `art/${name}_depth.png`;
  });
  const canvas = document.createElement('canvas');
  canvas.width = img.width;
  canvas.height = img.height;
  const g = canvas.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(img, 0, 0);
  const { data } = g.getImageData(0, 0, img.width, img.height);
  return (u, v) => {
    const x = Math.min(img.width - 1, Math.max(0, Math.round(u * (img.width - 1))));
    const y = Math.min(img.height - 1, Math.max(0, Math.round(v * (img.height - 1))));
    return data[(y * img.width + x) * 4] / 255;
  };
}

export async function loadArt(): Promise<Record<ArtName, Art>> {
  const loader = new TextureLoader();
  const names = Object.keys(sizes) as ArtName[];
  const entries = await Promise.all(
    names.map(async (name): Promise<[ArtName, Art]> => {
      const [texture, depth] = await Promise.all([
        loader.loadAsync(`art/${name}.webp`),
        FLAT.includes(name) ? () => 0.5 : readDepth(name),
      ]);
      texture.colorSpace = SRGBColorSpace;
      texture.anisotropy = 4;
      const [width, height] = sizes[name];
      return [name, { texture, width, height, depth }];
    }),
  );
  return Object.fromEntries(entries) as Record<ArtName, Art>;
}

export interface Placement {
  /** Top left corner and size on the stage. */
  x: number;
  y: number;
  scale: number;
  /** Middle depth, and how far the shape stands out around it. */
  z: number;
  relief: number;
  order: number;
}

/** A picture shaped into a 3D surface by its depth. Its origin is the middle of its bottom edge. */
export function layer(art: Art, place: Placement, material?: Material, segments = 56): Mesh {
  const width = art.width * place.scale;
  const height = art.height * place.scale;
  const geometry = new PlaneGeometry(1, 1, segments, segments);
  const position = geometry.getAttribute('position') as BufferAttribute;
  const uv = geometry.getAttribute('uv') as BufferAttribute;
  const pivot = at(place.x + width / 2, place.y + height, place.z);
  const p = new Vector3();
  for (let i = 0; i < position.count; i++) {
    const u = uv.getX(i);
    const v = 1 - uv.getY(i);
    at(place.x + u * width, place.y + v * height, place.z + (art.depth(u, v) - 0.5) * place.relief, p).sub(pivot);
    position.setXYZ(i, p.x, p.y, p.z);
  }
  geometry.computeBoundingSphere();
  const mesh = new Mesh(
    geometry,
    material ?? new MeshBasicMaterial({ map: art.texture, transparent: true, depthTest: false, depthWrite: false }),
  );
  mesh.position.copy(pivot);
  mesh.renderOrder = place.order;
  mesh.frustumCulled = false;
  return mesh;
}

const ROOM_TOP = 150;
const MARGIN = 500;
const TABLE_EDGE = 1600;

/** The dining room: a far wall, and a table that comes toward the camera. */
export function room(art: Art): Mesh<PlaneGeometry, MeshBasicMaterial> {
  const texture = art.texture;
  texture.wrapS = MirroredRepeatWrapping;
  texture.wrapT = MirroredRepeatWrapping;
  texture.needsUpdate = true;
  const width = art.width + MARGIN * 2;
  const height = art.height + MARGIN * 2;
  const geometry = new PlaneGeometry(1, 1, 24, 60);
  const position = geometry.getAttribute('position') as BufferAttribute;
  const uv = geometry.getAttribute('uv') as BufferAttribute;
  const p = new Vector3();
  for (let i = 0; i < position.count; i++) {
    const x = uv.getX(i) * width - MARGIN;
    const y = (1 - uv.getY(i)) * height - MARGIN;
    const z = y < TABLE_EDGE ? -14 : Math.min(8, -10 + ((y - TABLE_EDGE) / (art.height - TABLE_EDGE)) * 16);
    at(x, y + ROOM_TOP, z, p);
    position.setXYZ(i, p.x, p.y, p.z);
    uv.setXY(i, x / art.width, 1 - y / art.height);
  }
  const mesh = new Mesh(geometry, new MeshBasicMaterial({ map: texture, depthTest: false, depthWrite: false }));
  mesh.renderOrder = 0;
  mesh.frustumCulled = false;
  return mesh;
}
