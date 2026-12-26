import { bondFor } from '../drake/bonds';
import { clamp, damp, ease, mix, wrap, type Point } from './course';
import { bearing, elevation, type Ground } from './land';

export const STEP = 1 / 120;
export interface Pilot {
  turn: number;
  lift: number;
  dash: boolean;
  brake: boolean;
  follow: boolean;
}

export type Command = 'pass' | 'signal' | 'strike' | 'power' | 'target' | 'land';

export const idle: Pilot = { turn: 0, lift: 0, dash: false, brake: false, follow: false };

export function handling(index: number) {
  const d = bondFor(index)[0];
  return {
    cruise: 25.5 + 10 * (d.cadence - 1),
    turn: 1.28 * Math.sqrt(d.cadence / d.bulk),
    load: 0.46 + 0.54 * d.bulk,
    pull: 1.45 * d.cadence / d.scale,
    burst: 12.5 * d.scale,
    cadence: d.cadence
  };
}

export function flight(index = 0, p: Point = { x: 138, y: 96, z: 185 }, yaw = 0) {
  const tune = handling(index);
  return {
    ...p, index, yaw, pitch: 0, roll: 0, speed: tune.cruise, effort: 1, beat: 0.2, power: 0.63,
    climb: 0, surge: 0, clearance: 100, warning: false, edge: false, grounded: false, tune
  };
}
export type Flight = ReturnType<typeof flight>;

export function aim(f: Flight, target: Point) {
  return Math.hypot(wrap(bearing(f, target) - f.yaw) * Math.cos(f.pitch), elevation(f, target) - f.pitch);
}

export function guide(f: Flight, target: Point, dash = false): Pilot {
  const error = wrap(bearing(f, target) - f.yaw);
  return {
    turn: clamp(error * 2.5 - f.roll * 0.54, -1, 1),
    lift: clamp(elevation(f, target) * (Math.abs(error) > 1.6 ? 0.68 : 1.4), -1, 1),
    dash, brake: Math.abs(error) > 1.3, follow: true
  };
}

export function forward(f: Pick<Flight, 'pitch' | 'yaw'>): Point {
  const h = Math.cos(f.pitch);
  return { x: h * Math.sin(f.yaw), y: Math.sin(f.pitch), z: -h * Math.cos(f.yaw) };
}

export function advance(f: Flight, input: Pilot, land: Ground, dt = STEP) {
  if (f.grounded) return;
  const { tune } = f;
  const bearingHome = Math.atan2(-f.x, f.z);
  const extent = Math.hypot(f.x, f.z);
  const boundary = ease((extent - 766) / 87);
  const back = clamp(wrap(bearingHome - f.yaw) * 1.6, -1, 1);
  const turn = mix(clamp(input.turn, -1, 1), back, boundary);
  const fast = ease((f.speed - 29) / 26);
  const lift = Math.min(input.lift, 1 - ease((f.y - 285) / 48) * 1.25);
  f.edge = extent > 745;
  f.roll = damp(f.roll, turn * 1.06, 5.9 / tune.load, dt);
  const carve = Math.sin(f.roll) * tune.turn * clamp(27 / f.speed, 0.48, 1.3);
  f.yaw = wrap(f.yaw + dt * (carve + (back * boundary * 0.38)));
  const target = clamp(lift, -1, 1) * (lift >= 0 ? 0.79 : 1.19) - 0.053 * f.roll ** 2;
  const maxRate = tune.pull * (1 - fast * 0.52) * (target < f.pitch ? 1.36 : 1);
  const rate = clamp((target - f.pitch) * 4.6, -maxRate, maxRate);
  f.pitch += rate * dt;
  const throttle = input.dash && !input.brake ? ease(f.effort * 4) : 0;
  f.effort = clamp(f.effort + dt * (input.dash && !input.brake ? -0.115 / tune.load : 0.13 + (f.pitch < -0.4 ? 0.1 : 0)));
  const cruise = input.brake ? 12 : tune.cruise + throttle * tune.burst;
  const loss = (f.speed - cruise) * (input.brake ? 1.63 : 0.59) + 2.4 * f.roll ** 2;
  const gravity = 17.5 * Math.sin(f.pitch);
  f.speed = clamp(f.speed - (loss + gravity) * dt, 10, 58);
  const wing = input.brake ? 0.74 : 0.34 + 0.3 * Math.sin(f.beat * 0.13) + throttle * 0.63 + f.pitch * 0.94;
  f.power = damp(f.power, clamp(wing + Math.max(rate, 0) * 0.3, 0.075, 1), 3, dt);
  f.beat += (2.82 + f.power * 1.45) * tune.cadence * dt;
  f.climb = f.speed * Math.sin(f.pitch);
  f.surge = Math.max(0, rate) * fast;
  const dir = forward(f);
  f.x += f.speed * dir.x * dt;
  f.y += f.climb * dt;
  f.z += f.speed * dir.z * dt;
  const floor = land.top(f.x, f.z, 2.1);
  f.clearance = f.y - floor;
  const ahead = f.speed * (0.79 + fast * 0.35);
  f.warning = f.clearance < 16 ||
    f.y + ahead * dir.y < land.top(f.x + dir.x * ahead, f.z + dir.z * ahead, 3) + 10;
  if (f.clearance >= 3.6) return;
  if (f.clearance < 1.3 || f.climb < -9 || Math.abs(f.roll) > 0.94 || f.speed > 38) return 'impact';
  // Skim in ground effect under light load. A hard dive needs a real pull-out.
  f.y = floor + 3.6;
  f.pitch = Math.max(f.pitch, 0.11);
  f.speed *= 0.97;
}
