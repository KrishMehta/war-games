import * as T from 'three';

import { clamp, ease } from '../sim/course';
import { footing, keepRadius } from '../sim/keep';
import type { Ground, Obstacle } from '../sim/land';
import type { Air } from './air';
import type { Section } from './keep-masonry';
import { random, V } from './kit';

function breakAway(part: Section, rand: () => number) {
  const p = part.center;
  const angle = Math.atan2(p.x, p.z) + (rand() - 0.5) * 1.46;
  // The direct hit drives the lantern floor down and ejects the loose
  // stones inside the core. Thin capstones are still heavy masonry.
  const chip = part.loose;
  const floor = p.y > -3.4 && Math.hypot(p.x, p.z) < 9.8;
  const force = chip ? 5 + rand() * 17 : 1.3 + rand() * 5.8;
  const speed = force * (p.y < -18 ? rand() - 0.43 : 1);
  const vertical = chip ? rand() * 13 - 2 : floor ? -1.31 - rand() * 1.8 : rand() * 3.5 - 1.72;
  return {
    ...part, position: p.clone(), spin: 0,
    delay: chip ? rand() * 0.26 : floor ? 0.03 + rand() * 0.17 : 0.07 + rand() * 0.19 - p.y * 0.014,
    velocity: V(Math.sin(angle) * speed, vertical, Math.cos(angle) * speed),
    axis: V(Math.cos(angle), rand() - 0.5, -Math.sin(angle)).normalize(),
    rotation: (rand() * 1.62 + 0.93) * (rand() < 0.27 ? -1 : 1) * (chip ? 4 : 1),
    impact: null as { at: number; x: number; y: number; z: number } | null,
    resting: false
  };
}

const step = 1 / 60;

// The animated wall sections share one geometry. Only the hit tower allocates
// physics state. Run at fixed intervals so a checkpoint or a dropped frame
// reaches the same rubble field.
export class Fall {
  private original: Float32Array;
  private attr: T.BufferAttribute;
  private frame = 0;
  private settled = false;
  private pieces: ReturnType<typeof breakAway>[];
  private turn = new T.Matrix4();
  private floor: number;
  private ledge: number;

  constructor(readonly site: Obstacle, private ground: Ground, geometry: T.BufferGeometry, parts: Section[]) {
    this.attr = geometry.getAttribute('position') as T.BufferAttribute;
    this.original = new Float32Array(this.attr.array);
    const rand = random(319);
    this.pieces = parts.map(part => breakAway(part, rand));
    this.floor = ground.base(site.x, site.z);
    this.ledge = footing(site, this.floor) - site.y;
  }

  reset() {
    this.attr.array.set(this.original);
    this.attr.needsUpdate = true;
  }

  private move(part: ReturnType<typeof breakAway>, frame: number) {
    const p = part.position, v = part.velocity;
    v.y -= 10.25 * step;
    p.addScaledVector(v, step);
    part.spin += part.rotation * step;
    const radius = Math.hypot(p.x, p.z);
    const site = this.site;
    // Stones land on the surviving floor, the talus or the hillside.
    // Heavy sections break through the floor finish. Keep the highest
    // surviving teeth close to the collision ceiling.
    let surface = -26.15 - Math.max(0, part.bed - 0.63) * 2.25;
    if (radius > 10.8) {
      surface = this.ground.terrain(site.x + p.x, site.z + p.z) - site.y;
      if (radius < site.radius - 1.25) surface = Math.max(surface, this.ledge);
      if (p.y < this.ledge) {
        // Resolve impacts along the slope normal. Blocks glance off the steep
        // faces and keep moving until they reach the ground below.
        const bound = keepRadius(site, this.floor, p.y + site.y);
        if (radius < bound) {
          const x = p.x / radius, z = p.z / radius;
          const slope = 1.5 / 14 * Math.sqrt((this.ledge - p.y) / 14);
          const speed = x * v.x + z * v.z + slope * v.y;
          const impulse = Math.max(0, -1.3 * speed / (1 + slope * slope));
          p.x += (bound - radius) * x;
          p.z += (bound - radius) * z;
          v.x += impulse * x;
          v.z += impulse * z;
          v.y += impulse * slope;
        }
      }
    }
    const floor = surface + part.bed;
    if (p.y < floor && v.y < 0) {
      p.y = floor;
      if (!part.impact && part.bed > 0.56 && v.y < -5.7) {
        part.impact = { at: (frame + 1) * step, x: p.x, y: surface, z: p.z };
      }
      v.y = -v.y * 0.215;
      v.x *= 0.49;
      v.z *= 0.49;
      part.rotation *= 0.52;
      if (v.y < 0.59 && Math.hypot(v.x, v.z) < 1.08) part.resting = true;
    }
  }

  advance(elapsed: number) {
    const next = Math.min(36 * 60, Math.floor(elapsed / step));
    if (this.settled || next <= this.frame) return;
    const source = this.original, dest = this.attr.array;
    let changed = false;
    for (const part of this.pieces) {
      if (part.resting || part.delay >= next * step) continue;
      for (let j = Math.max(this.frame, Math.ceil(part.delay / step)); j < next && !part.resting; j++) {
        this.move(part, j);
      }
      const m = this.turn.makeRotationAxis(part.axis, part.spin).elements;
      const c = part.center, p = part.position;
      for (let i = part.start; i < part.stop; i += 3) {
        const x = source[i] - c.x, y = source[i + 1] - c.y, z = source[i + 2] - c.z;
        dest[i] = x * m[0] + y * m[4] + z * m[8] + p.x;
        dest[i + 1] = x * m[1] + y * m[5] + z * m[9] + p.y;
        dest[i + 2] = x * m[2] + y * m[6] + z * m[10] + p.z;
      }
      changed = true;
    }
    if (changed) this.attr.needsUpdate = true;
    this.frame = next;
    this.settled = this.pieces.every(part => part.resting);
  }

  dust(t: number, air: Air, brightness: number) {
    if (t > 10.2) return;
    const p = this.site;
    const rand = random(624);
    if (t < 0.46) {
      const pulse = brightness * (1 - t / 0.46) ** 2;
      air.motes.put(p.x, p.y + 1.5, p.z, 51, 43, pulse * 0.54, 34, 2.17, 4.9, 8);
    }

    // Small splinters overtake the main blocks. The hot faces cool first
    // and reveal the stone; smoke unwinds from a handful of larger pieces.
    if (t < 3.4) {
      for (let i = 0; i < 218; i++) {
        const a = i * 2.4, s = rand(), d = rand(), b = rand();
        const age = t - 0.33 * d;
        if (age <= 0) continue;
        const sin = Math.sin(a), cos = Math.cos(a);
        const impulse = 9 + 27 * s;
        const r = 2 + d * 8 + impulse * (1 - Math.exp(-age * 1.18));
        const h = -d * 7 + (17 * b - 6 - 5.21 * age) * age;
        const x = p.x + sin * r, y = p.y + h, z = p.z + cos * r;
        const width = 0.073 + d * 0.49;
        const heat = 1 - ease(age * (1.29 + b));
        const tint = 0.16 + 0.35 * s;
        air.chips.put(x, y, z, width, width * 1.31, 1 - ease((age - 1) / 2.07), b,
          tint + heat, tint * 0.91 + 0.3 * heat, tint * 0.81 + 0.09 * heat);
        if (heat > 0) {
          const streak = 0.062 * impulse * (1 - age);
          air.motes.put(x, y, z, 0.12 + width * 0.71, width, brightness * heat * 2.1, i,
            4.5, 1.16 + 3.45 * b, 0.31 + 4.23 * b ** 4, sin * streak, 0.06 * (17 * b - 6 - 10.42 * age), cos * streak);
        }
        if (i % 5 === 0) {
          const fall = Math.min(age, 1.32);
          const size = 0.42 + fall * (1.81 + s * 2.23);
          air.plume.put(x - sin * age, y + fall * 2.1, z - cos * age, size, size * 1.42,
            0.61 * ease(age * 8) * (1 - ease(age / 2.45)), b, 0.17, 0.142, 0.119);
        }
      }
    }

    // Powder vents at the opening seams. Each heavy section then raises
    // a second plume where it actually strikes the floor or scree.
    for (const piece of this.pieces) {
      if (piece.bed <= 0.56) continue;
      const seed = (piece.start * 0.5837) % 1;
      const c = piece.center;
      const age = t - piece.delay;
      if (age > 0 && age < 2.94 && seed < 0.72) {
        const size = 0.37 + 7.67 * (1 - Math.exp(-age * 1.49)) + age * seed;
        const spread = 1 + 0.53 * (1 - Math.exp(-age * 2.33));
        const weight = 0.52 * ease(age * 7.1) * (1 - ease(age / 2.94));
        const tone = 0.17 + 0.18 * seed;
        air.plume.put(p.x + c.x * spread + age, p.y + c.y + 1.7 * age - 2.33 * age * age, p.z + c.z * spread,
          size * 1.23, size, weight, seed, tone, tone * 0.87, tone * 0.74);
      }
      if (!piece.impact) continue;
      const hit = piece.impact, dt = t - hit.at;
      const life = dt / (2.75 + seed * 2.36);
      if (dt <= 0 || life >= 1) continue;
      const force = 1 - Math.exp(-dt * 1.79);
      const size = 2 + force * (5.51 + 6.47 * seed) + dt * 2.88;
      const plume = 0.42 * ease(dt * 6.7) * (1 - ease(life));
      const hue = 0.14 + 0.16 * seed;
      const x = p.x + hit.x + dt * 2.61, z = p.z + hit.z - dt;
      const y = p.y + hit.y + force * (1.36 + 2.78 * seed) + dt * 2.17;
      air.plume.put(x, y, z, size * 1.32, size, plume, seed, hue, hue * 0.897, hue * 0.81);
    }
  }
}
