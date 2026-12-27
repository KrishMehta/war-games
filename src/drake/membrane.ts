import * as T from 'three';

import { ease, PI } from '../sim/course';

export type PanelChart = { start: number; coordinates: number[] };

/** Two phases of the same pressure wave. Each point between the spars can
 * bow with the stroke. The tips, ribs and axillary folds stay on their bones.
 * Three applies these offsets before skinning in both the beauty and depth
 * passes, so there is no independent cloth simulation or shadow lag. */
export function rigMembrane(mesh: T.SkinnedMesh, charts: PanelChart[]) {
  const geometry = mesh.geometry;
  const { position, normal } = geometry.attributes;
  const panel = new T.BufferAttribute(new Float32Array(position.count * 4), 4);
  geometry.setAttribute('panel', panel);
  const field = [new Float32Array(position.count * 3), new Float32Array(position.count * 3)];
  for (const { start, coordinates } of charts) {
    panel.array.set(coordinates, start * 4);
    for (let i = start; i < start + coordinates.length / 4; i++) {
      const across = panel.getX(i),
        along = panel.getY(i),
        rib = panel.getW(i);
      const arch = Math.sin(across * PI) * ease((along - 0.05) * 2.26);
      const load = arch * (0.14 + 0.235 * along) * (rib < 1.5 ? 0.63 : 1);
      const trail = ease((along - 0.49) * 1.95);
      const lag = 0.21 + 1.21 * along * along + 0.13 * (rib + across) + 0.31 * trail * Math.sin(13 * across + rib);
      field[0][3 * i + 1] = load * Math.cos(lag);
      field[1][3 * i + 1] = load * Math.sin(lag);
    }
  }

  // Bake the change in the surface normal once for each phase. Neither
  // the vertex buffer nor the normal buffer has to be rebuilt in flight.
  geometry.morphTargetsRelative = true;
  geometry.morphAttributes.position = field.map(offset => new T.BufferAttribute(offset, 3));
  const bent = new T.BufferGeometry().setIndex(geometry.index);
  const shifted = new T.BufferAttribute(new Float32Array(position.count * 3), 3);
  bent.setAttribute('position', shifted);
  geometry.morphAttributes.normal = field.map(offset => {
    for (let i = 0; i < offset.length; i++) shifted.array[i] = position.array[i] + offset[i];
    bent.computeVertexNormals();
    const delta = new Float32Array(position.count * 3);
    for (let i = 0; i < delta.length; i++) delta[i] = bent.attributes.normal.array[i] - normal.array[i];
    return new T.BufferAttribute(delta, 3);
  });
  mesh.updateMorphTargets();
  return mesh.morphTargetInfluences!;
}
