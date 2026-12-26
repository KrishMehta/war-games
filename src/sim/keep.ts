import { clamp } from './course';

type Tower = { y: number; radius: number };

// The upper gallery shears away first. The falling walls leave a broken parapet.
export function keepCeiling(y: number, elapsed: number) {
  return y - 22 * clamp((elapsed - 0.45) / 2.05) ** 2;
}

// Above the cliff, keep the same cylindrical clearance used by the pilots.
// Below it, follow the widening foot of the rock down into the valley.
export const footing = (tower: Tower, floor: number) => Math.min(tower.y - 34.5, Math.max(floor + 2, -12));

export function keepRadius(tower: Tower, floor: number, height: number) {
  const depth = Math.max(0, footing(tower, floor) - height);
  return tower.radius + Math.min(58, (depth / 14) ** 1.5);
}

export function keepSurface(tower: Tower, floor: number, distance: number) {
  if (distance <= tower.radius) return tower.y;
  if (distance > tower.radius + 58) return -Infinity;
  return footing(tower, floor) - 14 * (distance - tower.radius) ** (2 / 3);
}
