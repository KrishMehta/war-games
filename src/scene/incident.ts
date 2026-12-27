import * as T from 'three';

import type { RiderPose } from '../rider';
import { clamp, ease, mix, PI } from '../sim/course';
import { bearing, translate } from '../sim/land';
import { discharge, duelLength, spire, type Rescue } from '../sim/rescue';
import type { Chase } from './chase';
import type { Flock, Mount } from './flock';
import { V } from './kit';

const a = V(), b = V(), centre = V(), eye = V();
const shoulder = new T.Quaternion();
const across = new T.Quaternion().setFromEuler(new T.Euler(0.16, PI - 0.1, -1.56, 'YXZ'));
const hip = V(), rest = V(0.04, 0.27, 0.89);

// A tumbling rider rotates about the hips, not the soles of the boots.
// Use the saddle's own moving frame, including the dip of the shoulder.
export function cradle(body: T.Object3D, seat: T.Object3D, progress: number) {
  const u = ease(progress);
  const swing = 4 * u * (1 - u);
  hip.set(0, 0.91, 0).applyQuaternion(body.quaternion).add(body.position);
  seat.worldToLocal(hip).lerp(rest, u);
  // Sweep past the near side of the neck. Leave room for the shoulders
  // to rotate clear of the dorsal plates before they settle.
  hip.x += 2.08 * swing;
  hip.y += 0.67 * swing;
  hip.y = mix(hip.y, Math.max(hip.y, rest.y + 1.32 * (1 - u)), ease(progress / 0.28));
  seat.localToWorld(hip);
  seat.getWorldQuaternion(shoulder).multiply(across);
  body.quaternion.slerp(shoulder, ease(progress / 0.86));
  body.position.set(0, -0.91, 0).applyQuaternion(body.quaternion).add(hip);
  return hip;
}
const release = (mount: Mount, dt: number, pose: RiderPose, position: T.Vector3, yaw: number, roll: number, pitch = 0) => {
  const rider = mount.rider!;
  if (rider.group.parent !== mount.root.parent) mount.root.parent!.add(rider.group);
  rider.group.position.copy(position);
  rider.group.rotation.set(pitch, -yaw, roll, 'YXZ');
  rider.update(dt, pose);
};

function restore(m?: Mount) {
  if (!m?.rider) return;
  const body = m.rider.group, seat = m.tack!.seat;
  if (body.parent !== seat) {
    seat.add(body);
    body.visible = true;
    body.scale.setScalar(1);
    m.tack!.update(0.1, 0, 0);
  }
}

export class Incident {
  private active?: Rescue;
  private releaseYaw = 0;

  update(r: Rescue | undefined, dt: number, lens: Chase, flock: Flock, reduced: boolean) {
    if (this.active !== r) {
      if (this.active) {
        restore(flock.mount(10));
        restore(flock.mount(4));
      }
      this.active = r;
    }
    if (!r || r.phase === 'approach') return;
    const liam = flock.mount(10)!, jack = flock.mount(4)!;
    const t = r.age, frozen = r.stopped;
    if (r.phase === 'attack') {
      const leap = clamp((t - 0.8) / 1.51);
      const stab = ease((t - 2.29) / 0.46) * (1 - ease((t - 2.85) / 0.51));
      jack.tack!.seat.localToWorld(a.set(0, -0.76, 0.05));
      liam.tack!.seat.localToWorld(b.set(-0.84 + 0.27 * stab, -0.34, 0.05 + 0.13 * stab));
      if (t > 0.8) {
        const step = a.lerp(b, leap);
        step.y += 2.2 * Math.sin(PI * leap);
        release(jack, dt, { state: leap < 0.7 ? 'jump' : 'dagger', wind: 1,
          rightHand: { x: -0.14, y: 1.29 - 0.27 * stab, z: -0.21 - 0.47 * stab } },
          step, r.liam.yaw - 1.28, 0.12 * leap, -0.21 * leap - 0.3 * stab);
      }
      if (t >= 2.75) {
        const fall = ease((t - 2.75) / (duelLength - 2.75));
        const from = liam.tack!.seat.localToWorld(a.set(0, -0.79, 0));
        const throwOff = translate(from, r.liam.yaw, 0.65 * fall, -1.66 * fall, 0.4 * Math.sin(fall * PI) - 0.9 * fall);
        const off = translate(r.target, r.f.yaw, (t - duelLength) * 8.9, 0, 4.8 * (1 - fall));
        a.copy(throwOff).lerp(off, ease((t - 2.78) / 1.36));
        release(liam, dt, { state: 'fall', wind: 1, vertical: -9 }, a, r.liam.yaw, 1.62 * fall, -0.43 * fall);
      }
      const zoom = reduced ? 0.42 : ease((t - 1.37) / 1.21);
      const open = ease((t - 2.92) / 1.72);
      const dist = mix(mix(16.4, 4.25, zoom), 16.8, open);
      centre.copy(r.liam).lerp(r.jack, 0.47 * (1 - ease((t - 1.39) / 0.79)));
      centre.y += 2.05 + 1.34 * Math.sin(PI * leap);
      if (t > 2.9) centre.lerp(liam.rider!.group.position, 0.77 * open);
      const dir = r.liam.yaw + 0.32 + 0.47 * (1 - zoom);
      eye.copy(translate(centre, dir, dist, 0, 0.65 + 0.35 * dist));
      lens.frame(centre, eye, 0, mix(49, 42, zoom));
      return;
    }

    // Tairn scoops the falling rider over his left foreleg. The injured
    // passenger stays low across the neck, ahead of Violet's saddle.
    if (r.riding) {
      const rider = flock.hero.tack!.seat;
      release(liam, dt, { state: 'exhausted', wind: 0.8 }, a.copy(r.origin), this.releaseYaw,
        1.62 + r.fall * 1.17, -0.43 + r.fall * 0.75);
      const passenger = cradle(liam.rider!.group, rider, r.phase === 'catch' ? t / 1.17 : 1);
      if (r.phase === 'catch') {
        const push = reduced ? 0 : ease((t - 0.15) / 2.16);
        centre.copy(passenger).lerp(rider.localToWorld(b.set(0, 0.63, 0.12)), 0.38 + 0.11 * push);
        rider.localToWorld(eye.set(mix(10.35, 2.48, push), mix(6.39, 1.93, push), mix(4.28, 2.92, push)));
        lens.frame(centre, eye, 0, mix(48, 39, push));
      }
    } else {
      const fall = r.fall;
      this.releaseYaw = r.liam.yaw + fall * 0.61;
      release(liam, frozen ? 0 : dt, { state: 'fall', wind: 1, vertical: -17 },
        a.copy(r.target), this.releaseYaw, 1.62 + fall * 1.17, -0.43 + fall * 0.75);
      if (!r.diving) {
        centre.copy(r.target).lerp(r.f, 0.074);
        eye.copy(translate(r.target, r.f.yaw, 12, -7.4, -6.6));
        lens.frame(centre, eye, 0, 53);
      }
    }

    // Jack returns to Baide, then drops to the signal post. The first
    // bolt breaks the gallery beneath him. Baide circles the broken wall.
    if (!r.riding) {
      const retreat = ease(r.fall / 1.18);
      liam.tack!.seat.localToWorld(a.set(-0.57, -0.34, 0.18));
      jack.tack!.seat.localToWorld(b.set(0, -0.79, 0));
      a.lerp(b, retreat);
      a.y += 2.1 * Math.sin(PI * retreat);
      release(jack, frozen ? 0 : dt, { state: 'jump', wind: 1 }, a, r.jack.yaw, -0.31);
    } else {
      const u = ease((r.transfer - 0.92) / 0.08);
      jack.tack!.seat.localToWorld(a.set(0, -0.79, 0));
      const fall = Math.max(r.impact - 0.3, 0);
      b.copy(spire).add(V(1.1, 0.69 - 6.7 * fall * fall, 1.36 + fall * 1.54));
      a.lerp(b, u);
      a.y += Math.sin(u * PI) * 3.7;
      jack.rider!.group.visible = fall < 1.68;
      if (u === 0) restore(jack);
      else if (jack.rider!.group.visible) release(jack, dt, { state: fall ? 'fall' : u < 1 ? 'jump' : 'idle' },
        a, bearing(spire, r.f), 0.995 * fall);
    }
    if (r.phase === 'strike') {
      if (t < discharge) {
        centre.copy(spire).add(V(1.1, 1.57, 1.36));
        eye.copy(translate(centre, bearing(spire, r.origin) + 0.52, reduced ? 7 : 8.8 - 3 * t, 0, 1.14));
        lens.frame(centre, eye, 0.04, 44);
        return;
      }
      const age = r.impact;
      const zoom = reduced ? 0.82 : ease((age - 0.05) / 1.78);
      const azimuth = bearing(spire, r.origin) - 0.49 + (reduced ? 0 : age * 0.11);
      const shake = reduced ? 0 : 0.8 * Math.sin(age * 35) * Math.exp(-age * 1.24);
      eye.copy(translate(spire, azimuth, mix(153, 71, zoom), 0, mix(28, 10, zoom) + shake));
      centre.copy(spire);
      centre.y += mix(10, -11.5, zoom) - shake;
      lens.frame(centre, eye, 0, 48);
    }
  }
}
