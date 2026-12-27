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
  Vector3,
} from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export type ModelName =
  | 'cottage_a_lite' | 'cottage_b_lite' | 'bakery_lite' | 'flowers_lite' | 'inn_lite' | 'clock_lite' | 'tree_lite'
  | 'cottage_a' | 'cottage_b' | 'bakery' | 'flowers' | 'inn' | 'clock' | 'windmill' | 'sails' | 'tree' | 'bush' | 'bridge' | 'lamp' | 'branch' | 'bug_far';

export interface Model {
  geometry: BufferGeometry;
  material: MeshStandardMaterial;
  /** Width, height and depth as sculpted. The origin is the middle of the base. */
  size: [number, number, number];
}

const NAMES: ModelName[] = [
  'cottage_a_lite', 'cottage_b_lite', 'bakery_lite', 'flowers_lite', 'inn_lite', 'clock_lite', 'tree_lite',
  'cottage_a', 'cottage_b', 'bakery', 'flowers', 'inn', 'clock', 'windmill', 'sails', 'tree', 'bush', 'bridge', 'lamp', 'branch', 'bug_far',
];
const ROUGH: Partial<Record<ModelName, number>> = { bug_far: 0.4 };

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

/** Kaitlyn or Marley: a whole body with bones and poses to move between. Kaitlyn also has faces to blend. */
export interface Actor {
  root: Object3D;
  meshes: Mesh[];
  bones: Map<string, Bone>;
  /** The turn of every bone in each pose. */
  poses: Record<string, Map<string, Quaternion>>;
  /** How far the hips move in each pose. */
  lifts: Record<string, Vector3>;
  /** Marley only: the picture of his tufts of hair. */
  tufts?: Texture;
}

/** `strandsOf` names the material that gets the fine strand pictures: hair or fur. */
async function readActor(file: string, strandsOf: string, pictures: string): Promise<Actor> {
  const textures = new TextureLoader();
  const [{ scene, animations }, strands, strandsNormal] = await Promise.all([
    new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(file),
    textures.loadAsync(`models/${pictures}_color.webp`),
    textures.loadAsync(`models/${pictures}_normal.webp`),
  ]);
  strands.colorSpace = SRGBColorSpace;
  for (const t of [strands, strandsNormal]) {
    t.wrapS = t.wrapT = RepeatWrapping;
    t.anisotropy = 4;
    t.flipY = false;
  }
  const meshes: Mesh[] = [];
  const faces: MeshStandardMaterial[] = [];
  const bones = new Map<string, Bone>();
  scene.traverse((o) => {
    if (o instanceof Mesh) {
      meshes.push(o);
      const look = o.material as MeshStandardMaterial;
      if (look.name === strandsOf) Object.assign(look, { map: strands, normalMap: strandsNormal });
      if (look.name === 'M_face') faces.push(look);
    }
    if (o instanceof Bone) bones.set(o.name, o);
  });
  for (const look of faces) {
    look.map = await textures.loadAsync('models/marley_face.webp');
    look.map.colorSpace = SRGBColorSpace;
    look.map.flipY = false;
    look.map.anisotropy = 4;
  }
  const tufts = faces.length ? await textures.loadAsync('models/tufts.webp') : undefined;
  if (tufts) Object.assign(tufts, { flipY: false, colorSpace: SRGBColorSpace });
  const poses: Actor['poses'] = {};
  const lifts: Actor['lifts'] = {};
  for (const clip of animations) {
    poses[clip.name] = new Map(
      clip.tracks.filter((t) => t.name.endsWith('.quaternion')).map((t) => [t.name.split('.')[0], new Quaternion().fromArray(t.values)]),
    );
    const lift = clip.tracks.find((t) => t.name === 'hips.position');
    lifts[clip.name] = lift ? new Vector3().fromArray(lift.values) : (bones.get('hips')?.position.clone() ?? new Vector3());
  }
  return { root: scene, meshes, bones, poses, lifts, tufts };
}

export async function loadModels(progress: (done: number) => void): Promise<{ models: Models; kaitlyn: Actor; marley: Actor; furniture: Object3D }> {
  const loader = new TextureLoader();
  let done = 0;
  const total = NAMES.length + 3;
  const step = <T>(value: T): T => {
    progress(++done / total);
    return value;
  };
  // Light models share the pictures of the full ones.
  const pictures = new Map<string, Promise<Texture>>();
  const picture = (name: string, color: boolean): Promise<Texture> => {
    const file = name.replace('_lite', '');
    if (!pictures.has(file)) pictures.set(file, fetchPicture(file, color));
    return pictures.get(file)!;
  };
  const fetchPicture = async (file: string, color: boolean): Promise<Texture> => {
    const texture = await loader.loadAsync(`models/${file}.webp`);
    texture.flipY = false;
    texture.anisotropy = 4;
    if (color) texture.colorSpace = SRGBColorSpace;
    return texture;
  };
  const kaitlyn = readActor('models/kaitlyn.glb', 'K_hair', 'hair').then(step);
  const marley = readActor('models/marley.glb', 'M_fur', 'fur').then(step);
  const furniture = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('models/room.glb').then(({ scene }) => step(scene));
  const entries = await Promise.all(
    NAMES.map(async (name): Promise<[ModelName, Model]> => {
      const [{ geometry, size }, map, normalMap] = await Promise.all([readMesh(name), picture(`${name}_color`, true), picture(`${name}_normal`, false)]);
      const material = new MeshStandardMaterial({ map, normalMap, normalMapType: ObjectSpaceNormalMap, roughness: ROUGH[name] ?? 0.85, metalness: 0 });
      return step([name, { geometry, material, size }]);
    }),
  );
  const models = Object.fromEntries(entries) as Models;
  return { models, kaitlyn: await kaitlyn, marley: await marley, furniture: await furniture };
}

/** One copy of a model, scaled to a height. */
export function copy(model: Model, height: number, own = false): Mesh<BufferGeometry, MeshStandardMaterial> {
  const mesh = new Mesh(model.geometry, own ? model.material.clone() : model.material);
  mesh.scale.setScalar(height / model.size[1]);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}
