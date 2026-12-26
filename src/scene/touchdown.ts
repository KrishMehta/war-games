import { Quaternion, Vector3 } from 'three';

import { soar } from '../drake/pose';
import { sweepTail } from '../drake/tail';
import { clamp, ease, mix } from '../sim/course';
import type { Landing } from '../sim/landing';
import type { Chase } from './chase';
import type { Mount } from './flock';

const aim = new Vector3(),
  eye = new Vector3(),
  side = new Vector3();
const curled = Array.from({ length: 8 }, () => new Quaternion());

// The original tail animation assumes the dragon lands once at a fixed
// time. Blend those same poses on the actual flare or launch instead.
export function touchdown(lens: Chase, hero: Mount, landing: Landing, t: number, reduced: boolean) {
  const { f, framing, land, fold } = landing;
  if (fold > 0 && (fold < 1 || t < 6.32)) {
    const { beast } = hero;
    const m = soar(t, f.beat, f.roll);
    m.fly = 0;
    m.impact = landing.stance?.impact ?? 0;
    sweepTail(beast, m);
    beast.tail.forEach((i, k) => curled[k].copy(beast.bones[i].quaternion));
    m.fly = 1;
    sweepTail(beast, m);
    beast.tail.forEach((i, k) => beast.bones[i].quaternion.slerp(curled[k], fold));
  }
  if (!framing) return;
  // Arc out over the exposed side of the field, keeping free look and
  // the chase camera's collision correction throughout the transition.
  const cam = lens.camera;
  const offset = eye.copy(cam.position).sub(f);
  const yaw = Math.atan2(-offset.x, offset.z) + (reduced ? 0 : -2.51) * framing;
  // Ignore a shortened chase boom once clear of its original ray. A
  // collision behind the tail should not yank the camera on the other side.
  const clear = ease(framing / 0.22);
  const span = Math.max(Math.hypot(offset.x, offset.z), 28 * clear);
  const radius = mix(span, (reduced ? 24 : 18.9) * hero.scale, framing);
  const lift = clamp(0.437 - lens.tilt, 0.15, 1.12);
  const high = mix(offset.y, Math.max(offset.y, 3.5), clear);
  const y = mix(high, radius * Math.tan(lift), framing) + (reduced ? 0 : 5 * Math.sin(Math.PI * framing));
  eye.set(f.x - radius * Math.sin(yaw), f.y + y, f.z + radius * Math.cos(yaw));
  for (let n = 1; n <= 8; n++) {
    const u = n / 8;
    const x = mix(f.x, eye.x, u),
      z = mix(f.z, eye.z, u);
    const h = land.top(x, z, 0.7) + 1.7;
    if (h > mix(f.y + 1, eye.y, u)) eye.y = Math.max(eye.y, f.y + 1 + (h - f.y - 1) / u);
  }
  const length = cam.position.distanceTo(side.set(f.x, f.y + 6.46, f.z)) + 5.65 * clamp(1.72 / cam.aspect, 1, 1.36);
  cam.getWorldDirection(aim).multiplyScalar(length).add(cam.position);
  side.set(f.x + 1.3 * Math.sin(f.yaw), f.y + 1.06 * hero.scale, f.z - 1.3 * Math.cos(f.yaw));
  lens.frame(aim.lerp(side, framing), eye, 0, mix(cam.fov, 47.5, framing));
  if (!reduced) {
    cam.rotateZ(f.roll * 0.105 * (1 - framing));
    cam.updateMatrixWorld();
  }
}
