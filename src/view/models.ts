import {
  BufferAttribute,
  BufferGeometry,
  Mesh,
  MeshStandardMaterial,
  ObjectSpaceNormalMap,
  SRGBColorSpace,
  Texture,
  TextureLoader,
} from 'three';

export type ModelName =
  | 'kaitlyn' | 'marley' | 'marley_alert' | 'marley_sleep'
  | 'cottage_a' | 'cottage_b' | 'tree' | 'bush' | 'bridge' | 'lamp' | 'branch' | 'bug_far';

export interface Model {
  geometry: BufferGeometry;
  material: MeshStandardMaterial;
  /** Width, height and depth as sculpted. The origin is the middle of the base. */
  size: [number, number, number];
}

const NAMES: ModelName[] = [
  'kaitlyn', 'marley', 'marley_alert', 'marley_sleep', 'cottage_a', 'cottage_b', 'tree', 'bush', 'bridge', 'lamp', 'branch', 'bug_far',
];
const ROUGH: Partial<Record<ModelName, number>> = { kaitlyn: 0.62, marley: 0.55, marley_alert: 0.55, marley_sleep: 0.55, bug_far: 0.4 };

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

export async function loadModels(progress: (done: number) => void): Promise<{ models: Models; faces: Record<'smile' | 'wow' | 'worry', Texture> }> {
  const loader = new TextureLoader();
  let done = 0;
  const total = NAMES.length + 2;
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
  const entries = await Promise.all(
    NAMES.map(async (name): Promise<[ModelName, Model]> => {
      const [{ geometry, size }, map, normalMap] = await Promise.all([readMesh(name), picture(`${name}_color`, true), picture(`${name}_normal`, false)]);
      const material = new MeshStandardMaterial({ map, normalMap, normalMapType: ObjectSpaceNormalMap, roughness: ROUGH[name] ?? 0.85, metalness: 0 });
      return step([name, { geometry, material, size }]);
    }),
  );
  const models = Object.fromEntries(entries) as Models;
  const [wow, worry] = await Promise.all([picture('kaitlyn_wow_color', true).then(step), picture('kaitlyn_worry_color', true).then(step)]);
  return { models, faces: { smile: models.kaitlyn.material.map!, wow, worry } };
}

/** One copy of a model, scaled to a height. */
export function copy(model: Model, height: number, own = false): Mesh<BufferGeometry, MeshStandardMaterial> {
  const mesh = new Mesh(model.geometry, own ? model.material.clone() : model.material);
  mesh.scale.setScalar(height / model.size[1]);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}
