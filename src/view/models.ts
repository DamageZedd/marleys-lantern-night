import {
  Bone,
  BufferAttribute,
  BufferGeometry,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  ObjectSpaceNormalMap,
  Quaternion,
  RepeatWrapping,
  SRGBColorSpace,
  Texture,
  TextureLoader,
} from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export type ModelName =
  | 'marley' | 'marley_alert' | 'marley_sleep'
  | 'cottage_a' | 'cottage_b' | 'bakery' | 'flowers' | 'inn' | 'clock' | 'windmill' | 'sails' | 'tree' | 'bush' | 'bridge' | 'lamp' | 'branch' | 'bug_far';

export interface Model {
  geometry: BufferGeometry;
  material: MeshStandardMaterial;
  /** Width, height and depth as sculpted. The origin is the middle of the base. */
  size: [number, number, number];
}

const NAMES: ModelName[] = [
  'marley', 'marley_alert', 'marley_sleep', 'cottage_a', 'cottage_b', 'bakery', 'flowers', 'inn', 'clock', 'windmill', 'sails', 'tree', 'bush', 'bridge', 'lamp', 'branch', 'bug_far',
];
const ROUGH: Partial<Record<ModelName, number>> = { marley: 0.55, marley_alert: 0.55, marley_sleep: 0.55, bug_far: 0.4 };

/** Reads the packed mesh format written by tools/pack.py. */
async function readMesh(name: string): Promise<{ geometry: BufferGeometry; size: [number, number, number] }> {
  const response = await fetch(`models/${name}.bin`);
  if (!response.ok) throw new Error(`Could not load the model ${name}`);
  const data = await response.arrayBuffer();
  const head = new Uint32Array(data, 0, 2);
  const [points, corners] = head;
  const box = new Float32Array(data, 8, 6);
  let at = 32;
  const position = new Float32Array(points * 3);
  const packed = new Uint16Array(data, at, points * 3);
  for (let i = 0; i < position.length; i++) position[i] = box[i % 3] + (packed[i] / 65535) * (box[3 + (i % 3)] - box[i % 3]);
  at += points * 6;
  const uv = new Uint16Array(data, at, points * 2);
  at += points * 4;
  const normal = new Int8Array(data, at, points * 4);
  at += points * 4;
  const index = points < 65536 ? new Uint16Array(data, at, corners) : new Uint32Array(data, at, corners);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(position, 3));
  geometry.setAttribute('uv', new BufferAttribute(uv, 2, true));
  geometry.setAttribute('normal', new BufferAttribute(normal, 4, true));
  geometry.setIndex(new BufferAttribute(index, 1));
  geometry.computeBoundingSphere();
  geometry.computeBoundingBox();
  return { geometry, size: [box[3] - box[0], box[4] - box[1], box[5] - box[2]] };
}

export type Models = Record<ModelName, Model>;

/** Kaitlyn: a whole body with bones, faces to blend, and a few poses to move between. */
export interface Person {
  root: Object3D;
  meshes: Mesh[];
  bones: Map<string, Bone>;
  /** The turn of every bone in each pose. */
  poses: Record<string, Map<string, Quaternion>>;
}

async function readPerson(file: string): Promise<Person> {
  const textures = new TextureLoader();
  const [{ scene, animations }, strands, strandsNormal] = await Promise.all([
    new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(file),
    textures.loadAsync('models/hair_color.webp'),
    textures.loadAsync('models/hair_normal.webp'),
  ]);
  strands.colorSpace = SRGBColorSpace;
  for (const t of [strands, strandsNormal]) {
    t.wrapS = t.wrapT = RepeatWrapping;
    t.anisotropy = 4;
    t.flipY = false;
  }
  const meshes: Mesh[] = [];
  const bones = new Map<string, Bone>();
  scene.traverse((o) => {
    if (o instanceof Mesh) {
      meshes.push(o);
      const look = o.material as MeshStandardMaterial;
      if (look.name === 'K_hair') Object.assign(look, { map: strands, normalMap: strandsNormal });
    }
    if (o instanceof Bone) bones.set(o.name, o);
  });
  const poses: Person['poses'] = {};
  for (const clip of animations) {
    poses[clip.name] = new Map(
      clip.tracks.filter((t) => t.name.endsWith('.quaternion')).map((t) => [t.name.split('.')[0], new Quaternion().fromArray(t.values)]),
    );
  }
  return { root: scene, meshes, bones, poses };
}

export async function loadModels(progress: (done: number) => void): Promise<{ models: Models; kaitlyn: Person }> {
  const loader = new TextureLoader();
  let done = 0;
  const total = NAMES.length + 1;
  const step = <T>(value: T): T => {
    progress(++done / total);
    return value;
  };
  const picture = async (file: string, color: boolean): Promise<Texture> => {
    const texture = await loader.loadAsync(`models/${file}.webp`);
    texture.flipY = false;
    texture.anisotropy = 4;
    if (color) texture.colorSpace = SRGBColorSpace;
    return texture;
  };
  const person = readPerson('models/kaitlyn.glb').then(step);
  const entries = await Promise.all(
    NAMES.map(async (name): Promise<[ModelName, Model]> => {
      const [{ geometry, size }, map, normalMap] = await Promise.all([readMesh(name), picture(`${name}_color`, true), picture(`${name}_normal`, false)]);
      const material = new MeshStandardMaterial({ map, normalMap, normalMapType: ObjectSpaceNormalMap, roughness: ROUGH[name] ?? 0.85, metalness: 0 });
      return step([name, { geometry, material, size }]);
    }),
  );
  const models = Object.fromEntries(entries) as Models;
  return { models, kaitlyn: await person };
}

/** One copy of a model, scaled to a height. */
export function copy(model: Model, height: number, own = false): Mesh<BufferGeometry, MeshStandardMaterial> {
  const mesh = new Mesh(model.geometry, own ? model.material.clone() : model.material);
  mesh.scale.setScalar(height / model.size[1]);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}
