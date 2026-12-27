import * as T from 'three';

import { type Battle } from '../sim/battle';
import { clamp, ease, mix, type Point } from '../sim/course';
import { bearing } from '../sim/land';
import { escape, mine, sites, town } from '../sim/town';
import { type Air } from './air';
import { type Chase } from './chase';
import { type Creatures } from './creatures';
import { type Streams } from './streams';
import { type Flock } from './flock';
import { random } from './kit';

const mouth = new T.Vector3();

export function closeUp(b: Battle, lens: Chase, reduced: boolean) {
  if (b.result) {
    if (b.result.won) lens.orbit({ ...mine, x: mine.x + 14, y: mine.y + 3 }, 1.97, 0.24, 49, 0.44, 52);
    else lens.orbit({ ...town, y: town.y + 13 }, 0.51, 0.58, 159, 0.36, 54);
  } else if (b.crossing) {
    const p = Math.min(...b.progress.filter(u => u >= 0));
    const target = escape(mix(p, 1, 0.52));
    target.y += 2.2;
    const u = ease((p - 0.78) / 0.22);
    const eye = new T.Vector3(mix(84, 49, reduced ? 0.32 : u), mine.y + mix(14, 5, reduced ? 0.32 : u), mine.z + 3.6);
    lens.frame(new T.Vector3().copy(target), eye, 0, 53);
  } else if (b.witness) {
    const w = b.firstDrop!;
    const p = { x: w.x, y: Math.max(b.land.top(w.x, w.z, 2) + 1.8, w.y), z: w.z };
    lens.orbit(p, -w.yaw - w.fall * (reduced ? 0 : 0.17) + 1.2, 0.34, 33 + 3 * w.fall, 0, 55);
  } else if (b.mourning) {
    const liam = b.riders[1];
    lens.orbit(liam, -liam.yaw + 1.98, 0.31, 29 + b.bondBroken * (reduced ? 0 : 3.3), 0, 55);
  } else if (b.stopped) {
    lens.orbit(b.target, -bearing(b.f, b.target), 0.23, 22, 0, 51);
  } else return false;
  return true;
}

const heading = new T.Vector3(), side = new T.Vector3(), across = new T.Vector3(), radial = new T.Vector3();
const rng = random(71480);
const cinders = Array.from({ length: 112 }, () => [rng(), rng(), rng(), rng()]);

function plume(jets: Streams, air: Air, origin: Point, target: Point, age: number, blue: boolean, reduced: boolean) {
  jets.put(origin, target, age, blue);
  heading.subVectors(target, origin);
  const length = heading.length();
  if (length < 0.1) return;
  heading.divideScalar(length);
  side.set(heading.z, 0, -heading.x);
  if (side.lengthSq() < 0.001) side.set(1, 0, 0);
  else side.normalize();
  across.crossVectors(heading, side);
  if (!blue) air.lightBreath(origin, heading, age, reduced);

  const nose = ease(age / 0.34), tail = ease((age - 0.56) / 0.44);
  const heat = ease((nose - tail) * 3);
  const opening = Math.min(length * 0.16, 15.6) * (blue ? 0.71 : 1);
  const n = blue ? 14 : 27;
  for (let j = 0; j < n; j++) {
    const [a, b, c, d] = cinders[j];
    const f = mix(tail, nose, (j + a) / n);
    const w = Math.sin(f * Math.PI);
    const width = 0.61 + opening * f;
    const angle = 6.28 * b + age * 2.19;
    radial.copy(side).multiplyScalar(Math.cos(angle)).addScaledVector(across, Math.sin(angle));
    const r = (0.29 + c * 0.51) * width;
    const x = mix(origin.x, target.x, f) + radial.x * r;
    const y = mix(origin.y, target.y, f) + radial.y * r + length * w * 0.023 + f * (1.6 + age * 4.3);
    const z = mix(origin.z, target.z, f) + radial.z * r;
    const size = width * (1.18 + d * 0.81);
    const alpha = heat * (0.57 + w * 0.43);
    if (blue) {
      air.plume.put(x, y, z, size, size, alpha * 0.56, d, 0.078, 0.169, 0.277);
      air.motes.put(x, y, z, size * 1.43, size * 1.43, alpha * 0.039, a, 0.12, 0.84, 3.81);
    } else {
      air.plume.put(x, y, z, size, size, alpha * 0.68, d, 0.13, 0.072, 0.046);
      air.motes.put(x, y, z, size * 1.47, size * 1.47, alpha * 0.054, a, 2.74, 0.483, 0.039);
    }
  }

  // Individual spits of fire break away from the turbulent shell. Give
  // each one a launch time and a velocity instead of stretching the plume
  // when the rider turns. Late embers cool and fall short of the tip.
  const count = reduced ? 12 : blue ? 31 : cinders.length;
  for (let i = 0; i < count; i++) {
    const [a, b, c, d] = cinders[i];
    const travel = (age - 0.57 * a) * (1.77 + 1.32 * b);
    if (travel <= 0 || travel >= 1.07 || travel < tail - 0.06) continue;
    const f = Math.min(travel, nose);
    const angle = c * 6.28;
    radial.copy(side).multiplyScalar(Math.cos(angle)).addScaledVector(across, Math.sin(angle));
    const r = (0.33 + 0.87 * d) * opening * f;
    const x = mix(origin.x, target.x, f) + radial.x * r;
    const y = mix(origin.y, target.y, f) + radial.y * r + Math.sin(f * Math.PI) * length * 0.023 - f * f * 1.42;
    const z = mix(origin.z, target.z, f) + radial.z * r;
    const w = 0.052 + 0.184 * c;
    const alpha = heat * ease(f * 4.31) * (1 - ease((travel - 0.54) * 1.93));
    const stretch = (0.67 + 1.27 * b) * Math.min(1, length / 69);
    air.motes.put(x, y, z, w, w, alpha, a, blue ? 0.91 : 6.32, blue ? 2.89 : 0.66 + 2.37 * a, blue ? 6 : 0.13,
      heading.x * stretch + 0.33 * radial.x, heading.y * stretch + 0.33 * radial.y, heading.z * stretch + 0.33 * radial.z);
  }
}

export function siege(b: Battle, dt: number, camera: T.PerspectiveCamera, flock: Flock, creatures: Creatures, air: Air, jets: Streams, reduced = false) {
  const t = b.time;
  for (const u of b.riders) {
    if (u.index === 10 && b.bondBroken >= 0 && u.y < b.land.top(u.x, u.z) - 3.5) continue;
    const rider = flock.wingman(u.index, dt, u, t, camera);
    if (rider && b.bondBroken >= 0 && u.index === 10) rider.pose(dt, u, t, 4.27, 0.02);
  }
  for (const [i, u] of b.fliers.entries()) creatures.fly('gryphon', i, u, t, 0.68, 0, 0);
  for (const w of b.wyverns) {
    if (w.grounded) continue;
    creatures.fly('wyvern', w.index, w, t, w.lure > t ? 1 : 0.67, ease(w.fall / 0.51), clamp(w.attack * 4));
    if (w.attack > 0) {
      creatures.mouth('wyvern', w.index, mouth);
      plume(jets, air, mouth, w.blast, 1 - w.attack, true, reduced);
    }
  }
  if (b.breath < 0.91) {
    const beast = flock.hero.beast;
    const direction = flock.hero.root.worldToLocal(new T.Vector3().copy(b.fire)).normalize();
    const bend = ease(b.breath / 0.18) * (1 - ease((b.breath - 0.47) / 0.37));
    for (const k of [beast.neck, beast.throat, beast.atlas, beast.head]) {
      beast.bones[k].rotation.y += 0.25 * Math.asin(direction.x) * bend;
      beast.bones[k].rotation.x -= 0.25 * Math.asin(direction.y) * bend;
    }
    beast.bones[beast.head].localToWorld(mouth.set(0, -0.46, 2.78));
    plume(jets, air, mouth, b.fire, b.breath / 0.91, false, reduced);
  }
  const a = b.ambush;
  if (!a?.from) return;
  const p = sites[a.target];
  for (let i = 0; i < 21; i++) {
    const k = clamp(a.age / 0.61 - i * 0.013);
    const x = mix(a.from.x, p.x, k), y = mix(a.from.y, p.y + 1.5, k) + 1.72 * Math.sin(k * Math.PI);
    const z = mix(a.from.z, p.z, k), size = 3 - i * 0.07;
    air.motes.put(x, y, z, size, size, 0.9 - 0.037 * i, i, 2.6, 2.1, 1.3);
    if (a.xaden) air.plume.put(x, y, z, size * 2, size * 2, 0.9, i, 0.023, 0.01, 0.038);
  }
}
