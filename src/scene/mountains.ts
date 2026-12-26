import * as T from 'three';

import { ease } from '../sim/course';
import { Ground } from '../sim/land';
import type { Stage } from './stage';
import { noise } from '../sim/rock';

// The original wall was only visible from the valley. Close the back and
// shoulders against the elevation grid so they can also be flown over.
export function mountain(stage: Stage) {
  const land = new Ground(stage.world.samples);
  stage.world.castle.traverse(node => {
    if (node instanceof T.Mesh) {
      const g = node.geometry;
      land.includeRoofs(g.attributes.position.array, g.index.array);
    }
  });
  const rock = new T.BufferGeometry();
  const points: number[] = [], tiles: number[] = [], tints: number[] = [], faces: number[] = [];
  const nx = 141, nz = 194;
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const z = -322 + 564 * j / nz;
    const lip = -31 - 10 * ease((-z - 18) / 13) - Math.max(0, Math.abs(z + 36) - 62) * 0.34;
    const x = -313 + (lip + 313) * i / nx;
    const k = j * (nx + 1) + i;
    const factor = Math.min(1, Math.max(0, (lip - x - 6) * 0.073));
    const stone = 0.6 + 0.27 * noise(x * 0.051, z * 0.038);
    const base = land.base(x, z);
    const surface = land.terrain(x, z);
    const rough = 6 * (noise(x * 0.135, z * 0.14) - 0.4) * factor;
    const y = surface > base + 0.7 ? surface + rough - 0.5 : base - 5;
    points.push(x, y, z);
    tiles.push(x / 10, z / 10);
    tints.push(stone * 0.81, stone * 0.87, stone * 0.98);
    if (i && j) faces.push(k - nx - 2, k - 1, k, k - nx - 2, k, k - nx - 1);
  }
  rock.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  rock.setAttribute('color', new T.Float32BufferAttribute(tints, 3));
  rock.setAttribute('uv', new T.Float32BufferAttribute(tiles, 2));
  rock.setIndex(faces);
  rock.computeVertexNormals();
  const mesh = new T.Mesh(rock, stage.kit.mat.strata);
  mesh.receiveShadow = true;
  stage.escarpment.root.add(mesh);
  return land;
}
