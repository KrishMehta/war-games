import { Vector3 } from 'three';

import { postures } from '../rider/posture';
import { clamp, mix, PI } from '../sim/course';
import type { Flight } from '../sim/flight';
import type { Chase } from './chase';
import type { Flock } from './flock';

export type Exhibit = 'portrait' | 'rider' | 'dragon' | 'companion';
export type Inspection = { exhibit: Exhibit; close: boolean };
export const plaza = { x: 2.47, y: -0.026, z: -1.86 };
const centre = new Vector3(), snout = new Vector3();

export function inspect(item: Inspection, f: Flight, t: number, dt: number, lens: Chase, flock: Flock,
  look: { x: number; y: number; z: number }) {
  const { hero, companion } = flock;
  const group = hero.rider!.group;
  const idx = f.index;
  if (item.exhibit === 'rider' || item.exhibit === 'portrait') {
    if (group.parent !== flock.root) flock.root.add(group);
    hero.root.visible = false;
    group.position.copy(plaza);
    group.rotation.set(0, PI - 0.39 + postures[idx].turn + look.x, 0);
    hero.rider!.update(dt, { state: 'idle', wind: 0.72, portrait: true });
    const zoom = clamp((item.close ? 0.99 : 0.456) - look.z * 0.72 + look.y * 0.37);
    lens.portrait(group.getObjectByName('Head')!, idx, zoom);
    return zoom;
  }

  const baby = item.exhibit === 'companion';
  const mount = baby ? companion : hero;
  hero.root.visible = !baby;
  companion.root.visible = baby;
  const p = { ...f, pitch: 0.03, roll: 0.048 * Math.sin(t * 0.6), yaw: PI };
  mount.place(p);
  mount.pose(dt, p, t, t * (baby ? 4.1 : 2.15), 0.31);
  const zoom = clamp((item.close ? 0.94 : 0.16) - look.z * 0.78);
  const distance = mount.scale * (5.99 + 31 * (1 - zoom) ** 1.36);
  const head = mount.beast.bones[mount.beast.head];
  head.getWorldPosition(snout);
  centre.copy(f).lerp(snout, 0.13 + 0.89 * zoom ** 2);
  centre.y += 0.34 * mount.scale;
  const pitch = clamp(0.21 + look.y, -0.79, 1.21);
  lens.orbit(centre, 0.76 + look.x, pitch, distance, 0.49, 53);
  return 0;
}
