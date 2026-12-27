import {
  BufferGeometry,
  Float32BufferAttribute,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  Sphere,
  Uint8BufferAttribute,
  Vector3,
  type Scene
} from 'three';

import { beach, lake, shore } from '../sim/posts';
import type { Ground } from '../sim/land';
import { boulder } from './outcrops';

const divisions = 288;

function location(i: number, r: number) {
  const a = (2 * Math.PI * i) / divisions;
  const w = shore(a) * r;
  return [lake.x + Math.sin(a) * 126 * w, lake.z + Math.cos(a) * 98 * w];
}

function strip(indices: number[], k: number, i: number) {
  const n = i === divisions - 1 ? k - i : k + 1;
  indices.push(k, k + divisions, n, n, k + divisions, n + divisions);
}

export function basin() {
  const positions = [lake.x, lake.y, lake.z],
    depths = [14, 0],
    current = [0, 0, 0.5];
  const indices: number[] = [];
  // Let the surface run a few metres below the stone. Its optical depth
  // reaches zero at the same contour used by the flight simulation.
  for (const r of [0.53, 0.78, 0.88, 0.94, 0.98, 1.04]) {
    for (let i = 0; i < divisions; i++) {
      const [x, z] = location(i, r);
      const k = positions.length / 3;
      positions.push(x, lake.y, z);
      depths.push(Math.min(14, (1 - r) * 65), 0);
      current.push(0, 0, 0.49 - 0.18 * r);
      if (k <= divisions) indices.push(0, k, i === divisions - 1 ? 1 : k + 1);
      else strip(indices, k - divisions, i);
    }
  }
  const mesh = new BufferGeometry();
  mesh.setAttribute('position', new Float32BufferAttribute(positions, 3));
  mesh.setAttribute('uv', new Float32BufferAttribute(depths, 2));
  mesh.setAttribute('current', new Float32BufferAttribute(current, 3));
  mesh.setIndex(indices);
  return mesh;
}

export function moraine(ground: Pick<Ground, 'base'>) {
  const points: number[] = [],
    indices: number[] = [],
    exposure: number[] = [];
  const trees: number[] = [],
    roots: number[] = [];
  let seed = 781;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const rings = 20;
  for (let j = 0; j <= rings; j++) {
    for (let i = 0; i < divisions; i++) {
      const a = (i * 2 * Math.PI) / divisions;
      const r = 0.947 + j * 0.024 + 0.014 * (random() - 0.5);
      const [x, z] = location(i, r);
      const y = ground.base(x, z);
      const gravel = 0.42 * Math.sin(23 * a) + 0.25 * Math.cos(47 * a) + 0.81 * (random() - 0.5);
      const level = r < 1 ? lake.y - 74 * (1 - r) : beach(r, y);
      const ridge = 0.81 * Math.sin(a * 12 + j * 0.14) + 1.27 * Math.cos(a * 6 - j * 0.04);
      const h =
        level + gravel * Math.min(1.8, 0.8 + 8 * Math.abs(1 - r)) + ridge * Math.min(1, Math.abs(1 - r) * 9);
      const grove = Math.sin(9 * a) + 0.73 * Math.sin(17 * a) - 0.36 * Math.cos(6 * a);
      const shade = j >= 3 && j <= 9 && grove > 0.09;
      points.push(x, h, z);
      exposure.push(shade ? 62 : 121, (shade ? 122 : 191) + random() * 35, 0);
      if (j < rings) strip(indices, j * divisions + i, i);
      if (shade && j < 9 && y < h && h > lake.y + 1 && random() < 0.42) {
        roots.push(x, h - 0.62, z);
        trees.push(
          (4.8 + 8.9 * random()) * Math.min(1, (j - 1) * 0.23),
          Math.floor(8 * random()),
          0.32 + 0.31 * random()
        );
      }
    }
  }
  // Tumble clusters of broken slate onto the contour where ice scoured
  // the basin. Merge the stones into the bank to keep a single draw call.
  for (let i = 0; i < divisions; i++) {
    if (random() > 0.65 + 0.3 * Math.cos(i * 0.14)) continue;
    const k = (divisions * (random() < 0.34 ? 3 : 2) + i) * 3;
    const spread = 1 + 1.61 * random();
    for (let j = 0; j < 4; j++) {
      const size = spread * (0.21 + 0.72 * random());
      const x = points[k] + (random() - 0.5) * 4;
      const z = points[k + 2] + (random() - 0.5) * 4;
      const y = points[k + 1] + 0.23 * size;
      boulder(points, indices, exposure, x, y, z, size, random);
    }
  }
  const shore = new BufferGeometry();
  shore.setAttribute('position', new Float32BufferAttribute(points, 3));
  shore.setAttribute('uv', new Float32BufferAttribute(new Float32Array((points.length / 3) * 2).fill(-1), 2));
  shore.setAttribute('exposure', new Uint8BufferAttribute(exposure, 3, true));
  shore.setIndex(indices);
  shore.computeVertexNormals();
  const stand = new InstancedBufferGeometry();
  stand.setAttribute('root', new InstancedBufferAttribute(new Float32Array(roots), 3));
  stand.setAttribute('tree', new InstancedBufferAttribute(new Float32Array(trees), 3));
  stand.instanceCount = roots.length / 3;
  stand.boundingSphere = new Sphere(new Vector3(lake.x, lake.y, lake.z), 191);
  return { shore, stand, ringSize: divisions };
}

export function alpineLake(scene: Scene, land: Ground) {
  const group = new Group();
  group.name = 'Lake beyond the wards';
  const stone = scene.getObjectByName('Fractured rock 0') as Mesh;
  const river = scene.getObjectByName('Glacial river and tributaries') as Mesh;
  const trees = scene.getObjectByName('Fir, spruce and larch 5') as Mesh;
  const { shore, stand } = moraine(land);
  stand.setAttribute('position', trees.geometry.attributes.position);
  stand.setIndex(trees.geometry.index);
  const pines = new Mesh(stand, trees.material);
  pines.renderOrder = trees.renderOrder;
  const water = new Mesh(basin(), river.material);
  water.renderOrder = river.renderOrder;
  group.add(new Mesh(shore, stone.material), water, pines);
  return group;
}
