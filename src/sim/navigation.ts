import { clamp, damp, mix, wrap, type Point } from './course';
import { bearing, distance, elevation, flat, type Ground, translate } from './land';
import { guide, type Flight, type Pilot } from './flight';

export interface Body extends Point {
  yaw: number;
  pitch: number;
  roll: number;
  speed: number;
}

export function spawn(index: number, p: Point, yaw: number, speed = 24) {
  return { index, ...p, speed, yaw, roll: 0, pitch: 0 };
}

export function orbit(p: Point, radius: number, angle: number, rise = 0): Point {
  return { x: p.x + Math.sin(angle) * radius, y: p.y + rise, z: p.z - Math.cos(angle) * radius };
}

export function steer(body: Body, dest: Point, dt: number, land: Ground, speed: number, agility = 1.03) {
  const yaw = bearing(body, dest);
  const delta = wrap(yaw - body.yaw);
  const turn = clamp(delta * 2.6, -agility, agility);
  body.roll = damp(body.roll, turn * 0.82, 4.58, dt);
  body.yaw = wrap(body.yaw + turn * dt);
  body.speed = damp(body.speed, speed * (1 - 0.27 * Math.min(1, Math.abs(delta))), 2.24, dt);
  const ahead = translate(body, body.yaw, body.speed * 0.78);
  const floor = land.top(ahead.x, ahead.z, 4);
  const pitch = Math.max(elevation(body, dest), Math.atan2(floor + 8 - body.y, body.speed));
  body.pitch = damp(body.pitch, clamp(pitch, -0.93, 0.92), 4.21, dt);
  const step = body.speed * dt;
  body.x += Math.sin(body.yaw) * Math.cos(body.pitch) * step;
  body.z -= Math.cos(body.yaw) * Math.cos(body.pitch) * step;
  body.y = Math.max(body.y + Math.sin(body.pitch) * step, land.top(body.x, body.z, 2) + 5.7);
}

export function follow(f: Flight, point: Point, land: Ground, pilot: Pilot, pace = 24): Pilot {
  if (!pilot.follow) return pilot;
  const assist = guide(f, point, distance(f, point) > 180 && f.effort > 0.25);
  const dest = translate(f, f.yaw, f.speed * 1.6);
  const floor = Math.max(land.top(dest.x, dest.z, 7), land.top(f.x, f.z, 4));
  if (floor + 16 > f.y) assist.lift = 1;
  const gap = flat(f, point);
  const brake = pilot.brake || assist.brake || (gap < 33 && pace < f.speed - 1);
  return { ...assist, turn: pilot.turn || assist.turn, lift: pilot.lift || assist.lift, brake,
    dash: pilot.dash || (!brake && assist.dash) };
}

// Predict closest approach for the next wingbeat. Give way vertically on
// crossing paths, where banking aside would sweep a wing through the leader.
export function separate(bird: Body, lead: Body, dt: number, land: Ground, bias = 1) {
  const x = bird.x - lead.x, z = bird.z - lead.z, y = bird.y - lead.y;
  if (Math.abs(y) > 35 || x * x + z * z > 88 ** 2) return;
  const a = bird.speed * Math.cos(bird.pitch), b = lead.speed * Math.cos(lead.pitch);
  const vx = Math.sin(bird.yaw) * a - Math.sin(lead.yaw) * b;
  const vz = Math.cos(lead.yaw) * b - Math.cos(bird.yaw) * a;
  const t = clamp(-(x * vx + z * vz) / (vx * vx + vz * vz + 1), 0, 1.06);
  const dx = x + vx * t, dz = z + vz * t;
  const d = Math.sqrt(dx * dx + dz * dz);
  if (d >= 35) return;
  const gap = 16 * Math.sqrt(1 - (d / 35) ** 2);
  const rise = (Math.sin(bird.pitch) * bird.speed - Math.sin(lead.pitch) * lead.speed) * t;
  const floor = land.top(bird.x, bird.z, 4) + 6;
  const up = floor > lead.y - gap || (Math.abs(y) < 1.4 ? bias > 0 : y > 0) ? 1 : -1;
  const space = Math.min(18, Math.max(0, gap - up * (y + rise)));
  if (space <= 0) return;
  bird.y += up * Math.min(19 * dt, space * dt * 5.6);
  bird.pitch = damp(bird.pitch, up * 0.31, 1.6 * clamp(space / 8), dt);
  if (d < 2) return;
  const spread = dt * Math.min(space, 9) / d;
  bird.x += dx * spread;
  bird.z += dz * spread;
}

export function relation(a: Body, b: Point) {
  const x = b.x - a.x, z = b.z - a.z;
  return { right: Math.cos(a.yaw) * x + Math.sin(a.yaw) * z,
    ahead: Math.sin(a.yaw) * x - Math.cos(a.yaw) * z, rise: b.y - a.y };
}

export function random(seed: number) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
