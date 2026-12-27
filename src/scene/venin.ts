import * as T from 'three';

import { clamp, ease, TAU, type Point } from '../sim/course';
import { sites } from '../sim/town';
import { casters } from '../venin/caster';
import { Channels } from '../venin/channels';
import { fracture, scar } from '../venin/scorch';
import type { Air } from './air';
import { random } from './kit';

type Bound = Point & { owner: number; fall: number; yaw?: number; speed?: number };
const facing = [-2.254, -0.731, 0.386, 1.069];
const frac = (x: number) => x - Math.floor(x);
const rand = random(14103);
const flecks = Array.from({ length: 24 }, () => [rand(), rand(), rand(), rand()]);

// Darkness and flame already fill the streets. Reserve a deeper, pure red
// for the sources of power and let it turn blue as it reaches each wyvern.
export class Venin {
  readonly root = new T.Group();
  private readonly conduits = new Channels(this.root);
  private readonly stone = fracture();
  private readonly actors;
  constructor(scene: T.Scene) {
    this.root.name = 'Channelers at Resson';
    const create = casters();
    this.actors = sites.map((p, id) => {
      const actor = create(id),
        mark = scar(this.stone, id);
      actor.group.position.copy(p);
      actor.group.rotation.y = facing[id];
      mark.position.copy(p);
      mark.position.y += 0.019;
      this.root.add(actor.group, mark);
      return { ...actor, mark };
    });
    scene.add(this.root);
  }

  update(
    t: number,
    camera: T.PerspectiveCamera,
    air: Air,
    ages: number[],
    wyverns: Bound[],
    selected: number,
    reduced: boolean
  ) {
    if (!this.root.visible) return;
    this.conduits.begin(reduced);
    const eye = camera.position;
    for (let i = 0; i < this.actors.length; i++) {
      const actor = this.actors[i],
        p = sites[i];
      const age = ages[i] ?? -1;
      const alive = age < 0;
      const focus = selected === i;
      const strength = (focus ? 1.37 : 0.89) * (reduced ? 0.69 : 1);
      const near = 1 - ease((eye.distanceTo(p) - 227) / 292);
      // Keep both feet planted as the dragon crosses overhead.
      const dx = eye.x - p.x,
        dz = eye.z - p.z;
      const range = Math.hypot(dx, dz);
      const look = Math.sin(Math.atan2(dx, dz) - facing[i]) * ease(range * 0.133);
      const elevation = clamp(Math.atan2(eye.y - p.y, range), -0.29, 1.31);
      actor.pose(t, age, focus, reduced, look, elevation);
      const uniforms = actor.mark.material.uniforms;
      uniforms.clock.value = reduced ? 0 : t;
      uniforms.heat.value = alive ? strength : 1 - ease(age * 2.86);
      if (near <= 0) continue;
      if (alive) {
        this.conduits.draw(p, actor.hands, t, strength * near);
        this.drain(p, actor.hands, air, t, strength * near, reduced);
      } else if (age < 1.7) this.embers(p, age, air, reduced);
    }
    for (let i = 0; i < Math.min(8, wyverns.length); i++) {
      const wyvern = wyverns[i],
        id = wyvern.owner;
      const actor = this.actors[id];
      if (!actor) continue;
      if (wyvern.fall >= 0) {
        if (wyvern.fall < 0.737) this.conduits.break(wyvern, wyvern.fall, i, camera);
        if (wyvern.fall < 1.21) this.lost(wyvern, wyvern.fall, i, air, reduced);
      } else if ((ages[id] ?? -1) < 0) {
        const range = Math.min(eye.distanceTo(sites[id]), eye.distanceTo(wyvern));
        const strength = (1 - ease((range - 164) / 232)) * (0.61 + 0.39 * ease((range - 21) / 68));
        this.conduits.sustain(actor.hands[i % 2], wyvern, i, t, id === selected, strength);
      }
    }
    this.conduits.drawFrame();
  }

  private drain(p: Point, hands: T.Vector3[], air: Air, t: number, strength: number, reduced: boolean) {
    const { x, y, z } = p;
    const u = reduced ? 0 : t;
    const power = strength * (0.92 + 0.068 * Math.cos(u * 7.29 + x));

    air.motes.put(x, y + 1.563, z, 4.216, 2.911, 0.119 * power, 0, 3.39, 0.009, 0.006);
    air.motes.put(x, y + 0.58, z, 7.46, 3.1, 0.084 * power, 0, 2.14, 0.009, 0.006);
    for (const h of hands) {
      air.motes.put(h.x, h.y, h.z, 0.33, 0.33, power, 1, 7.84, 0.191, 0.024);
      air.motes.put(h.x, h.y, h.z, 1.19, 1.39, 0.343 * power, 1, 3.28, 0.048, 0.011);
    }
    for (let j = 0; j < 20; j++) {
      const [a, b, c, d] = flecks[j];
      const travel = frac(u * (0.249 + a * 0.171) + b + x * 0.17);
      const az = TAU * (d + travel * 0.47);
      const r = (0.36 + c * 1.46) * (0.97 - 0.56 * travel);
      const size = 0.043 + 0.113 * a;
      const tx = x + r * Math.cos(az),
        tz = z + r * Math.sin(az);
      air.motes.put(
        tx,
        y + 0.09 + travel * (3.35 + c * 3.51),
        tz,
        size,
        size * (1.78 + 2.11 * b),
        power * (1 - travel),
        c,
        4.6,
        0.079,
        0.037,
        -0.18 * Math.sin(az), 0.15 + 0.23 * d, 0.18 * Math.cos(az)
      );
      if (!reduced) {
        const w = 0.036 + 0.05 * c;
        air.chips.put(tx, y + travel * 2.69, tz, w, 1.67 * w, (1 - travel) * 0.89, a, 0.081, 0.014, 0.011);
      }
      if (j < 5)
        air.plume.put(
          tx,
          y + travel * 4.37,
          tz,
          1.846 + travel,
          2.41 + travel,
          strength * 0.297 * ease(travel * 12) * (1 - travel),
          d,
          0.084,
          0.006,
          0.006
        );
    }
  }

  private embers(p: Point, age: number, air: Air, reduced: boolean) {
    const k = reduced ? 0.38 : 1;
    const f = clamp(age / 1.7);
    for (let i = 0; i < 24; i++) {
      const [a, b, c, d] = flecks[i];
      const r = (0.51 + 3.84 * a) * k * (1 - Math.exp(-3.477 * age)),
        x = p.x + r * Math.cos(TAU * b),
        z = p.z + r * Math.sin(TAU * b);
      const y = p.y + 1.53 + age * (2 + 5.13 * c) * k;
      if (i < 9)
        air.plume.put(
          x,
          y,
          z,
          1.41 + age * 3.03,
          2.31 + age * 3.36,
          0.92 * (1 - ease(f)),
          d,
          0.029 + 0.161 * (1 - f) ** 5,
          0.017,
          0.027
        );
      const drift = y - 3.17 * age * age;
      const width = 0.053 + 0.28 * a;
      air.chips.put(x + 1.36 * age, drift + 0.24, z, width, 1.32 * width, 1 - ease(f), a, 0.21 * (1 - f), 0.031, 0.018);
      air.motes.put(
        x,
        drift,
        z,
        0.171 + 0.141 * a,
        0.311 + 0.093 * c,
        k * (1 - ease(age)),
        b,
        5.31,
        0.138,
        0.021,
        k * 0.41 * Math.cos(TAU * b), 0.34 * (1 - f), k * 0.41 * Math.sin(TAU * b)
      );
    }
  }

  private lost(p: Bound, age: number, id: number, air: Air, reduced: boolean) {
    const k = reduced ? 0.37 : 1;
    const f = clamp(age / 1.21),
      strength = (1 - ease(f)) * k;
    air.motes.put(p.x, p.y, p.z, 16.43, 15.27, 0.43 * strength * (1 - ease(age * 3.1)), id, 0.247, 1.31, 4.18);
    const heading = p.yaw ?? 0;
    const drift = (p.speed ?? 26) * 0.52;
    for (let i = 0; i < 24; i++) {
      const [a, b, c, d] = flecks[i];
      const rad = (2.43 + 10.543 * a) * k * (1 - Math.exp(-4.383 * age)),
        az = TAU * b + id;
      // Once severed, blue fire and scales lag behind the diving body.
      const lag = age * (0.13 + 0.72 * d) * k;
      const x = p.x + rad * Math.cos(az) - Math.sin(heading) * drift * lag;
      const z = p.z + rad * Math.sin(az) + Math.cos(heading) * drift * lag;
      const y = p.y + age * (7.34 * c - 2.18) + 9.4 * lag * lag;
      const w = 0.114 + 0.212 * d;
      const stretch = (1 - f) * (1.16 + 0.97 * c);
      air.motes.put(x, y, z, w, w, strength, d, 0.331, 1.79, 4.375,
        stretch * Math.cos(az), 0.41 * stretch, stretch * Math.sin(az));
      air.chips.put(x, y - 1.4 * lag, z, w * 0.72, w * 1.32, strength, b, 0.046, 0.19 * (1 - f), 0.41 * (1 - f));
      if (i < 6) {
        const size = 3.27 + age * (4.1 + 4 * a);
        air.plume.put(x, y, z, size, size * 1.34, 0.72 * strength, c, 0.052, 0.104, 0.213);
      }
    }
  }

  dispose() {
    this.conduits.dispose();
    this.stone.dispose();
    this.actors[0].skin.geometry.dispose();
    for (const { skin, mark } of this.actors) {
      skin.skeleton.dispose();
      skin.material.dispose();
      mark.geometry.dispose();
      mark.material.dispose();
    }
    this.root.removeFromParent();
  }
}
