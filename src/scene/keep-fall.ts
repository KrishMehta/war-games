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
  const chip = part.stop - part.start <= 72 && part.bed < 0.57;
  const force = chip ? 5 + rand() * 17 : 1.3 + rand() * 5.8;
  const speed = force * (p.y < -18 ? rand() - 0.43 : 1);
  const vertical = chip ? rand() * 13 - 2 : rand() * 3.5 - 1.72;
  return {
    ...part, position: p.clone(), spin: 0,
    delay: chip ? rand() * 0.26 : 0.07 + rand() * 0.19 - p.y * 0.014,
    velocity: V(Math.sin(angle) * speed, vertical, Math.cos(angle) * speed),
    axis: V(Math.cos(angle), rand() - 0.5, -Math.sin(angle)).normalize(),
    rotation: (rand() * 1.62 + 0.93) * (rand() < 0.27 ? -1 : 1) * (chip ? 4 : 1),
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

  private move(part: ReturnType<typeof breakAway>) {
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
        this.move(part);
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
    if (t < 0.58) {
      const pulse = brightness * (1 - t / 0.58) ** 2;
      air.motes.put(p.x, p.y + 1.5, p.z, 78, 68, 0.93 * pulse, 34, 2.9, 4.9, 8);
    }
    // A bright spray on the initial break, then a separate wave of dust
    // when the lantern and upper gallery strike the floor below.
    for (let i = 0; i < 148; i++) {
      const a = i * 2.4, s = rand(), d = rand(), b = rand();
      const sin = Math.sin(a), cos = Math.cos(a);
      if (t < 2) {
        const size = 0.34 + d * 2.3;
        const r = 2 + (13 + 17 * s) * t;
        air.motes.put(p.x + sin * r, p.y - d * 7 + (12 * b - 3 - 5 * t) * t, p.z + cos * r,
          size, size, Math.sqrt(brightness) * clamp(1.54 - t * (1 + d)), i, 5.7, 1.53 + 4 * b, 0.43 + 5 * b ** 4);
      }
      const later = i % 3 !== 0;
      const time = t - (later ? 1.53 + 1.17 * s : 0.025 + s * 0.8);
      if (time <= 0) continue;
      const life = time / (3.4 + d * 3.94);
      const density = 0.28 * ease(time * 3) * (1 - ease(life));
      const r = 3 + b * 8.3 + (7.2 + 9.7 * d) * (1 - Math.exp(-time * 0.64));
      const h = later ? -25 + time * (1.1 + 3.2 * s) : -d * 12.3 + 2.6 * time - 2.5 * time ** 2;
      const size = 4 + 14 * (1 - Math.exp(-time * 1.24)) + time * b * 4;
      const hue = 0.62 + 0.4 * d;
      air.plume.put(p.x + r * sin + time * 1.98, p.y + h, p.z + r * cos,
        size * 1.37, size, density, i * 0.282, hue * 0.28, hue * 0.258, hue * 0.232);
    }
  }
}
