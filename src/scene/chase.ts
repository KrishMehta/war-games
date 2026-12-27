import * as T from 'three';

import { bondFor } from '../drake/bonds';
import { portraitFrames } from '../rider/portrait';
import { clamp, damp, ease, mix, PI, wrap, type Point } from '../sim/course';
import type { Flight } from '../sim/flight';
import type { Ground } from '../sim/land';
import { landing } from './field';
import { V } from './kit';

const fromEye = V(), fromTarget = V();
const target = V(), eye = V(), direction = V(), ray = V();

export class Chase {
  readonly camera = new T.PerspectiveCamera(52, 1, 0.17, 4600);
  angle = 0;
  tilt = 0;
  yaw = 0;
  pitch = 0;
  private fov = 52;
  private room = 1;

  resize(w: number, h: number) {
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  private set(eye: T.Vector3, target: T.Vector3, fov: number, roll = 0, shift = 0) {
    const cam = this.camera;
    if (cam.view?.enabled) cam.clearViewOffset();
    cam.position.copy(eye);
    cam.up.set(0, 1, 0);
    cam.lookAt(target);
    cam.rotateZ(roll);
    cam.fov = fov;
    cam.updateProjectionMatrix();
    // Lens shift frees the left side of the composition for the menu.
    cam.projectionMatrix.elements[8] = -shift;
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    cam.updateMatrixWorld();
  }

  portrait(head: T.Object3D, index: number, zoom: number) {
    const camera = this.camera,
      aspect = camera.aspect;
    const tall = aspect <= 1;
    const [, , , x, y, z] = portraitFrames[index];
    // Preserve the calibrated perspective as the player switches from
    // the upper body to a closer look at the face. Pull the camera back
    // only for the whole figure, to keep the legs in proportion.
    const seated = T.MathUtils.smoothstep(zoom, 0, 0.76);
    const dist = T.MathUtils.lerp(3.95, -z, seated);
    const wide = tall ? 4.01 : 2.27,
      close = tall ? 0.868 : 0.53;
    const height = wide * Math.pow(close / wide, zoom) * Math.max(1, (tall ? 0.46 : 1.21) / aspect);
    const shiftX = tall ? 0.5 : Math.min(0.758, 0.72 + 0.022 * zoom);
    const lift = zoom < 0.75 ? 0 : T.MathUtils.smoothstep(zoom, 0.75, 1);
    const shiftY = tall ? 0.075 + 0.123 * zoom + 0.032 * lift : 0.126 + 0.234 * zoom + 0.045 * lift;
    // Move the lens parallel to the subject. Aiming a wide lens diagonally
    // past the face would elongate the features at the side of the frame.
    camera.rotation.set(0, -0.39, 0, 'YXZ');
    const dx = x * seated,
      dy = T.MathUtils.lerp(0.455, y, seated);
    target.set(dx, dy, -dist).applyQuaternion(camera.quaternion);
    head.getWorldPosition(camera.position).sub(target);
    camera.fov = (2 * Math.atan((0.5 * height) / dist) * 180) / Math.PI;
    camera.setViewOffset(aspect, 1, (0.5 - shiftX) * aspect + dx / height, 0.5 - shiftY - dy / height, aspect, 1);
    camera.updateMatrixWorld();
  }

  title(f: Flight, t: number, reduced: boolean) {
    const wide = this.camera.aspect > 1.1;
    const u = reduced ? 0 : Math.sin(t * 0.167);
    const angle = .846 + .053 * u;
    const distance = wide ? 16.85 : 17.5;
    eye.set(f.x - Math.sin(angle) * distance, f.y + 3.16 + u * .66, f.z + Math.cos(angle) * distance);
    target.set(f.x, f.y - .057, f.z);
    this.set(eye, target, wide ? 49.5 : 65, 0, wide ? .537 : 0);
  }

  mount(f: Flight, clock: number, scale: number, reduced: boolean) {
    if (clock < 0) {
      const dolly = reduced ? 0 : ease(1 + clock / 2.38);
      eye.set(landing.x - 2.2 + 0.9 * dolly, landing.y + 2.7 + 0.2 * dolly, landing.z + 22.8 - dolly * 4.5);
      this.set(eye, target.set(landing.x, landing.y + 3.76, landing.z), 52);
      return;
    }
    const m = clamp((clock - 0.38) / 3.8), a = ease((m - 0.02) / 0.71);
    const sweep = ease((m - 0.41) / 0.47), back = ease((m - 0.61) / 0.4);
    const open = ease((clock - 3.98) / 1.62);
    const theta = (0.956 - 0.92 * sweep) * (1 - open);
    const dist = mix((7.64 - 1.34 * a + .53 * back) * scale, 21.3, open);
    const up = mix((1.93 + 5.38 * a + .7 * back - 3.38) * scale, 9.62, open);
    eye.set(f.x + Math.sin(theta) * dist, f.y + up, f.z - Math.cos(theta) * dist);
    target.set(f.x + 2.86 * (1 - ease((m - 0.425) / 0.425)) * scale,
      f.y + mix((1.025 + 4.37 * ease((m - 0.07) / 0.74) - 3.38) * scale, 1.18, open),
      f.z + mix((-2.09 + 1.12 * sweep) * scale, 4.8, open));
    this.set(eye, target, mix(49 - 9 * a + 4 * back, 53, open));
  }

  private frameFlight(f: Flight, yaw: number, pitch: number, speed: number, angle: number) {
    const scale = clamp(1.66 / this.camera.aspect, .96, 1.44);
    const mount = mix(.78, 1, clamp(bondFor(f.index)[0].scale / 1.12));
    const length = (31.7 + 1.65 * speed) * scale * mount;
    const climb = Math.sin(pitch), level = Math.cos(pitch);
    const lateral = Math.sin(yaw), forward = -Math.cos(yaw);
    direction.set(lateral * level, climb, forward * level);
    // Carry the saddle position up and down with the frame. A world-Y
    // offset used to vanish in a dive, hiding the rider behind the tail.
    const lift = length * Math.tan(angle * PI / 360) * .338;
    target.set(-lateral * climb, level, -forward * climb).multiplyScalar(lift).add(f);
    eye.copy(target).addScaledVector(direction, -length);
    return length;
  }

  chase(dt: number, f: Flight, land: Ground, reduced: boolean, snap = false) {
    const turn = reduced ? 17 : 8.8;
    this.yaw = snap ? f.yaw : this.yaw + wrap(f.yaw - this.yaw) * (1 - Math.exp(-turn * dt));
    this.pitch = snap ? f.pitch : damp(this.pitch, f.pitch, 9.7, dt);
    const speed = ease((f.speed - 20) / 33);
    const yaw = this.yaw + this.angle;
    const pitch = clamp(this.pitch * .93 + this.tilt - .164, -1.44, 1.27);
    const goal = reduced ? 55 : 52.4 + 8.1 * speed;
    this.fov = snap ? goal : damp(this.fov, goal, 3.3, dt);
    const length = this.frameFlight(f, yaw, pitch, speed, this.fov);

    // Sweep from the saddle towards the lens. Shorten immediately at rock
    // and ease out when clear, so a crenellation cannot fling the eye back.
    const origin = ray.copy(f);
    origin.y += 2.15;
    const segments = Math.ceil(length / 1.8);
    const step = direction.copy(eye).sub(origin).multiplyScalar(1 / segments);
    let room = 1;
    let raise = 0;
    for (let k = 1; k <= segments; k++) {
      origin.add(step);
      const floor = land.top(origin.x, origin.z, .93) + 1.9;
      const height = floor - origin.y;
      if (height < 0) continue;
      if (height < 3.6 || k < 3) {
        raise = Math.max(raise, height * segments / k);
      } else {
        room = (k - 1.4) / segments;
        break;
      }
    }
    this.room = snap ? room : Math.min(room, damp(this.room, room, 4.7, dt));
    origin.copy(f);
    origin.y += 2.15;
    eye.lerpVectors(origin, eye, this.room);
    eye.y = Math.max(eye.y + this.room * Math.min(raise, 12), land.top(eye.x, eye.z, .94) + 1.93);
    if (this.room < 1) {
      eye.y = Math.max(eye.y, f.y + 10 * (1 - this.room));
      target.lerp(origin, 1 - this.room);
    }
    this.set(eye, target, this.fov, reduced ? 0 : f.roll * .097);
  }

  flyby(f: Flight, time: number, reduced: boolean) {
    // Look back across the five switchbacks as they fall beneath the tail.
    const t = ease((time - 5.6) / 2);
    const end = ease((time - 8.25) / 2.34);
    const yaw = mix(mix(PI, 2 * PI - 1.02, t), f.yaw + 2 * PI, end);
    const pitch = mix(-0.26, -0.79, t * (1 - end));
    const range = mix(mix(22.03, 31.4, end), 48, t * (1 - end));
    eye.set(f.x - range * Math.sin(yaw) * Math.cos(pitch), f.y - range * Math.sin(pitch) + mix(3.96, 5.3, end),
      f.z + range * Math.cos(yaw) * Math.cos(pitch));
    target.set(f.x + 4.8 * Math.sin(yaw), f.y + mix(1.18, 5.1, end), f.z - 4.8 * Math.cos(yaw));
    if (reduced) {
      // Follow the mounting lens around the turn. A fixed world-space
      // offset would wind up in front of the dragon as the heading changes.
      const side = Math.sin(f.yaw), forward = -Math.cos(f.yaw);
      eye.set(f.x - side * 21.3, f.y + 9.62, f.z - forward * 21.3);
      target.set(f.x + side * 4.8, f.y + 1.18, f.z + forward * 4.8);
    }
    // Hand back the controls with exactly the same lens as the first
    // interactive frame, including the wider boom on square displays.
    const settle = reduced ? ease((time - 5.6) / 5.04) : ease((time - 9.28) / 1.36);
    const speed = ease((f.speed - 20) / 33);
    const fov = mix(53, reduced ? 55 : 52.4 + 8.1 * speed, settle);
    if (settle > 0) {
      fromEye.copy(eye);
      fromTarget.copy(target);
      this.frameFlight(f, f.yaw, f.pitch * .93 - .164, speed, fov);
      eye.lerp(fromEye, 1 - settle);
      target.lerp(fromTarget, 1 - settle);
    }
    this.set(eye, target, fov, reduced ? 0 : f.roll * .097 * settle);
  }

  report(seat: T.Object3D, victory: boolean) {
    const aspect = this.camera.aspect;
    const wide = aspect > 1.85;
    if (victory) {
      target.set(-0.48, 0.34, -0.05);
      eye.set(-3.65, 2.25, 2.09);
    } else {
      // Frame the carrier and the entire wind-blown fork on the open
      // side of the report. Wider screens make more room for controls.
      target.set(1.57, 1.24, -2.07);
      eye.set(9.3, 6.35, 2.16);
    }
    eye.sub(target).multiplyScalar(Math.max(1, 1.55 / aspect)).add(target);
    this.frame(seat.localToWorld(target), seat.localToWorld(eye), wide ? 0.544 : 0.485);
  }

  frame(centre: T.Vector3, from: T.Vector3, shift: number, fov = 41) {
    this.set(from, centre, fov, 0, shift);
  }

  orbit(p: Point, angle: number, pitch: number, distance: number, shift: number, fov = 43) {
    const h = distance * Math.cos(pitch);
    eye.set(p.x + Math.sin(angle) * h, p.y + distance * Math.sin(pitch), p.z + Math.cos(angle) * h);
    this.set(eye, target.copy(p), fov, 0, shift);
  }
}
