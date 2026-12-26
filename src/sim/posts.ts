import { clamp, ease, mix, type Point } from './course';
import { townSurface } from './town';

export const wards = 226;
export const lake = { x: -91, y: -141, z: 32 };
export const outpost = { x: -110, y: 103, z: -442 };
export const headquarters = { x: -405, y: 58, z: 348 };
export const forts = [outpost, headquarters];
export const belfries = [[-33, 26, 29], [33, 26, 29], [-33, -26, 24], [33, -26, 24],
  [-9, 27, 19], [9, 27, 19]];

export function shore(a: number) {
  return 1 + 0.074 * Math.sin(a * 5) + 0.047 * Math.cos(a * 11) - 0.032 * Math.sin(a * 19);
}

export const lakeRadius = (x: number, z: number) => {
  const u = (x - lake.x) / 126, v = (z - lake.z) / 98;
  return Math.hypot(u, v) / shore(Math.atan2(u, v));
};

export function beach(radius: number, floor: number) {
  const rim = lake.y + 7.4;
  return radius <= 1 ? lake.y : radius < 1.09 ? mix(lake.y, rim, (radius - 1) / 0.09) :
    mix(rim, Math.min(floor - 9, rim), ease((radius - 1.09) / 0.32));
}

function fortHeight(p: Point, x: number, z: number, extra: number) {
  x -= p.x;
  z -= p.z;
  const dx = Math.abs(x), dz = Math.abs(z);
  if (dx > 50 + extra || dz > 47 + extra) return -Infinity;
  let h = p.y - clamp(Math.max(dx - 41, dz - 34), 0, 8) * 14;
  if (dx <= 34 + extra && dz <= 28 + extra && (dx > 31 - extra || dz > 24 - extra)) h = p.y + 10;
  if (dx < 21 + extra && z < -6 + extra && z > -24 - extra) h = p.y + 23;
  if (dx < 7 + extra && z > 21 - extra && z < 29 + extra) h = p.y + 13;
  if (Math.abs(dx - 25) < 5 + extra && Math.abs(z - 7) < 13 + extra) h = p.y + 11;
  for (const [a, b, top] of belfries) {
    if ((x - a) ** 2 + (z - b) ** 2 < (6.4 + extra) ** 2) h = Math.max(h, p.y + top);
  }
  return h;
}

export function frontierSurface(x: number, z: number, extra: number, floor: number) {
  let y = Math.max(floor, townSurface(x, z, extra));
  if (x > -318 && x < 133 && z > -120 && z < 199) {
    const r = lakeRadius(x, z);
    if (r <= 1.41) y = Math.max(y, beach(r, floor));
  }
  for (const p of forts) y = Math.max(y, fortHeight(p, x, z, extra));
  return y;
}
