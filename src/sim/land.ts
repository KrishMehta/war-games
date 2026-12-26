import { keepSurface } from './keep';
import { clamp, ease, mix, type Point } from './course';

export const distance = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
export const flat = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.z - a.z);
export const bearing = (a: Point, b: Point) => Math.atan2(b.x - a.x, a.z - b.z);
export const elevation = (a: Point, b: Point) => Math.atan2(b.y - a.y, flat(a, b));
export const translate = (p: Point, yaw: number, ahead: number, right = 0, rise = 0): Point => ({
  x: p.x + Math.sin(yaw) * ahead + Math.cos(yaw) * right,
  y: p.y + rise,
  z: p.z - Math.cos(yaw) * ahead + Math.sin(yaw) * right
});

export type Obstacle = Point & { radius: number; name: string };
export const towers = [
  { x: -83, z: -506, y: 88, radius: 17, name: 'Westwatch' },
  { x: 290, z: -441, y: 58, radius: 17, name: 'Northwatch' },
  { x: 427, z: -33, y: 81, radius: 17, name: 'Eastwatch' }
] as const;

const inverse = Math.sqrt(440 / 2790);
const grid = (x: number) => clamp((0.5 + inverse * Math.sinh(Math.asinh(3 * x / (880 * inverse)) / 3)) * 320, 0, 319.999);
const size = 560;

// Top faces of the original three academy precincts. A two metre cell is
// narrower than any mount. Binning once also keeps camera sweeps cheap.
export class Ground {
  private roofs = new Int16Array(size * size).fill(-32000);
  obstacles: Obstacle[] = [];
  frontier = false;

  constructor(readonly soil: Int16Array) {
    if (soil.length !== 321 ** 2) throw Error('Incomplete flight terrain');
  }

  includeRoofs(vertices: ArrayLike<number>, indices: ArrayLike<number>) {
    for (let i = 0; i < indices.length; i += 3) {
      const a = indices[i] * 3, b = indices[i + 1] * 3, c = indices[i + 2] * 3;
      const ax = vertices[a] * 0.5 + 280, az = vertices[a + 2] * 0.5 + 280;
      const dx = (vertices[b] - vertices[a]) * 0.5, dz = (vertices[b + 2] - vertices[a + 2]) * 0.5;
      const ex = (vertices[c] - vertices[a]) * 0.5, ez = (vertices[c + 2] - vertices[a + 2]) * 0.5;
      const det = dx * ez - dz * ex;
      if (Math.abs(det) < 0.0001) continue;
      const x0 = Math.max(0, Math.floor(ax + Math.min(0, dx, ex)));
      const x1 = Math.min(size - 1, Math.ceil(ax + Math.max(0, dx, ex)));
      const z0 = Math.max(0, Math.floor(az + Math.min(0, dz, ez)));
      const z1 = Math.min(size - 1, Math.ceil(az + Math.max(0, dz, ez)));
      for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
        const u = ((x - ax) * ez - (z - az) * ex) / det;
        const v = ((z - az) * dx - (x - ax) * dz) / det;
        if (u < -0.001 || v < -0.001 || u + v > 1.001) continue;
        const y = vertices[a + 1] * (1 - u - v) + vertices[b + 1] * u + vertices[c + 1] * v;
        const k = z * size + x;
        this.roofs[k] = Math.max(this.roofs[k], Math.ceil(y * 64));
      }
    }
  }

  base(x: number, z: number) {
    const u = grid(x), v = grid(z), i = Math.floor(u), j = Math.floor(v);
    const k = j * 321 + i, soil = this.soil;
    const y = mix(mix(soil[k], soil[k + 1], u - i), mix(soil[k + 321], soil[k + 322], u - i), v - j) / 32;
    return Math.max(-274, y);
  }

  ridge(x: number, z: number) {
    const span = Math.abs(z + 36);
    const front = -32 - 11 * ease((-z - 18) / 13) - Math.max(0, span - 62) * 0.34;
    const inland = front - x;
    return 50.4 + Math.min(inland * (inland < 0 ? 1.66 : 0.68), 51)
      + (5 * Math.sin(z * 0.06) + 11 * Math.sin(x * 0.054)) * ease(inland / 48);
  }

  terrain(x: number, z: number) {
    const base = this.base(x, z);
    if (this.frontier) return base;
    if (x >= 92 || x < -310 || z > 237 || z < -319) return base;
    const end = Math.min((x + 310) / 120, (237 - z) / 110, (319 + z) / 110);
    let h = this.ridge(x, z);
    if (z < -25 && z > -99 && x > -40 && x < -12) h = Math.max(51.1, h);
    if (x > -4 && x < 78) h = Math.max(h, -8 - (x + 4) * 3.8);
    return Math.max(base, mix(base, h, ease(end)));
  }

  top(x: number, z: number, extra = 0) {
    let y = this.terrain(x, z);
    if (!this.frontier && Math.abs(x) < 554 && Math.abs(z) < 554) {
      const k = Math.round(z * 0.5 + 280) * size + Math.round(x * 0.5 + 280);
      const r = this.roofs;
      y = Math.max(y, Math.max(r[k], r[k + 1], r[k - 1], r[k + size], r[k - size]) / 64);
    }
    for (const p of this.obstacles) {
      const d2 = (x - p.x) ** 2 + (z - p.z) ** 2;
      if (d2 < (p.radius + extra) ** 2) y = Math.max(y, p.y);
      else if (!this.frontier && d2 < (p.radius + 58 + extra) ** 2) {
        y = Math.max(y, keepSurface(p, this.base(p.x, p.z), Math.sqrt(d2) - extra));
      }
    }
    return y;
  }

  // Terrain and towers interrupt both a sighting and a shot. Stop short of
  // the destination so a signal aimed at a parapet can reach its near face.
  visible(a: Point, b: Point, stop = 0) {
    const d = distance(a, b);
    const steps = Math.ceil(d / 6);
    for (let i = 1; i < steps && i * d < (d - stop) * steps; i++) {
      const f = i / steps;
      if (mix(a.y, b.y, f) < this.top(mix(a.x, b.x, f), mix(a.z, b.z, f))) return false;
    }
    return true;
  }
}
