import * as T from 'three';

import { portraitFrames } from '../rider/portrait';
import { clamp, damp, ease, mix, PI, wrap, type Point } from '../sim/course';
import type { Flight } from '../sim/flight';
import type { Ground } from '../sim/land';
import { landing } from './field';
import { V } from './kit';

const target = V(), eye = V(), direction = V(), ray = V();

export class Chase {
  readonly camera = new T.PerspectiveCamera(52, 1, 0.17, 4600);
  angle = 0;
  tilt = 0;
  yaw = 0;
  pitch = 0;
  private fov = 52;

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
    const angle = 0.84 + 0.054 * u;
    eye.set(f.x - Math.sin(angle) * 16.8, f.y + 4.28 + u * 0.72, f.z + Math.cos(angle) * 16.8);
    target.set(f.x, f.y - 0.54, f.z);
    this.set(eye, target, wide ? 49 : 65, 0, wide ? 0.515 : 0);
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
    const open = ease((clock - 4.03) / 1.57);
    const theta = (0.956 - 0.92 * sweep) * (1 - open);
    const dist = mix((7.18 - 0.65 * a + 0.42 * back) * scale, 19.1, open);
    const up = mix((1.81 + 5.61 * a + 0.66 * back - 3.38) * scale, 8.4, open);
    eye.set(f.x + Math.sin(theta) * dist, f.y + up, f.z - Math.cos(theta) * dist);
    target.set(f.x + 2.86 * (1 - ease((m - 0.425) / 0.425)) * scale,
      f.y + mix((1.025 + 4.37 * ease((m - 0.07) / 0.74) - 3.38) * scale, 1.18, open),
      f.z + mix((-2.09 + 1.12 * sweep) * scale, 4.8, open));
    this.set(eye, target, mix(49 - 9 * a + 4 * back, 53, open));
  }

  chase(dt: number, f: Flight, land: Ground, reduced: boolean, snap = false) {
    const turn = reduced ? 17 : 9;
    this.yaw = snap ? f.yaw : this.yaw + wrap(f.yaw - this.yaw) * (1 - Math.exp(-turn * dt));
    this.pitch = snap ? f.pitch : damp(this.pitch, f.pitch, 9, dt);
    const yaw = this.yaw + this.angle;
    const pitch = clamp(this.pitch * 0.9 + this.tilt - 0.235, -1.4, 1.27);
    const speed = ease((f.speed - 20) / 33);
    const size = clamp(1.72 / this.camera.aspect, 1, 1.36);
    const lead = 5.65 * size;
    direction.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
    target.copy(f).addScaledVector(direction, lead);
    target.y += 6.46;
    const length = (35.9 + 2.6 * speed) * size;
    eye.copy(target).addScaledVector(direction, -length);
    const origin = ray.copy(f);
    origin.y += 2.3;
    const step = direction.copy(eye).sub(origin).multiplyScalar(0.1);
    for (let k = 1; k <= 10; k++) {
      origin.add(step);
      const floor = land.top(origin.x, origin.z, 0.7) + 1.7;
      if (floor < origin.y) continue;
      if (floor - origin.y < 3.5) eye.y = Math.max(eye.y, floor);
      else {
        eye.copy(origin).addScaledVector(step, -1.4);
        eye.y = Math.max(eye.y, f.y + 3.2);
        break;
      }
    }
    this.fov = damp(this.fov, reduced ? 55 : 53 + 8 * speed, 3, dt);
    this.set(eye, target, this.fov, reduced ? 0 : f.roll * 0.105);
  }

  flyby(f: Flight, time: number, reduced: boolean) {
    // Look back across the five switchbacks as they fall beneath the tail.
    const t = ease((time - 5.6) / 2);
    const end = ease((time - 8.25) / 2.34);
    const yaw = mix(mix(PI, 2 * PI - 1.02, t), f.yaw + 2 * PI, end);
    const pitch = mix(-0.26, -0.79, t * (1 - end));
    const range = mix(mix(19.7, 26.2, end), 46, t * (1 - end));
    eye.set(f.x - range * Math.sin(yaw) * Math.cos(pitch), f.y - range * Math.sin(pitch) + mix(3.31, 6.42, end),
      f.z + range * Math.cos(yaw) * Math.cos(pitch));
    target.set(f.x + 5 * Math.sin(yaw), f.y + mix(1.13, 5.1, end), f.z - 5 * Math.cos(yaw));
    if (reduced) {
      eye.set(f.x + 18, f.y + 11, f.z - 12);
      target.copy(f);
    }
    this.set(eye, target, 53);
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
