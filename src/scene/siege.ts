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

function plume(jets: Streams, air: Air, origin: Point, target: Point, age: number, t: number, blue: boolean) {
  jets.put(origin, target, age, blue);
  const k = ease(age / 0.34), tail = ease((age - 0.56) / 0.44);
  const n = blue ? 23 : 38;
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const f = mix(tail, k, u);
    const breadth = Math.sin(f * 3.1);
    const a = i * 7.52 + t * 15;
    const size = (blue ? 4.3 : 5.48) * (0.26 + f * 0.6 + breadth * 0.51);
    const x = mix(origin.x, target.x, f) + Math.cos(a) * breadth;
    const y = mix(origin.y, target.y, f) + breadth * (1.82 + Math.sin(a));
    const z = mix(origin.z, target.z, f) + 0.8 * Math.sin(a * 2.3) * breadth;
    const alpha = clamp((k - tail) * 2);
    if (blue) {
      air.motes.put(x, y, z, size * 1.71, size * 1.8, alpha * 0.15, i, 0.36, 1.46, 5);
      air.plume.put(x, y, z, size * 1.1, size * 1.28, alpha, i, 0.24, 0.57, 0.96);
    } else {
      air.motes.put(x, y, z, size * 1.86, size * 1.86, 0.09 * alpha, i, 2.42, 0.59, 0.039);
      air.plume.put(x, y + size * 0.36, z, size * 1.7, size * 1.57, 0.72 * alpha, i, 0.26, 0.11, 0.042);
    }
  }
}

// Charge travels from the rider's hands to a single point above the target.
// The last fork can still be steered while the other combatants are frozen.
function fork(b: Battle, camera: T.Camera, air: Air) {
  const c = b.target;
  const vertical = new T.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
  const right = new T.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
  const end = new T.Vector3().copy(c).addScaledVector(right, b.arc.x * 8.3).addScaledVector(vertical, b.arc.y * 8.3);
  for (let i = 0; i <= 114; i++) {
    const f = i / 114, j = Math.sin(i * 2.9) * 0.21 + Math.sin(i * 0.43) * 0.56;
    const x = end.x + (1 - f) * (j + Math.sin(f * 10) * 1.38);
    const y = end.y + (1 - f) * 13;
    const z = end.z + (1 - f) * Math.sin(i * 0.51) * 0.34;
    air.motes.put(x, y, z, 0.31, 0.36, 0.91, i, 0.97, 2.46, 4.61);
    if (f > 0.36 && f < 0.79) {
      const dx = (f - 0.36) * (6.3 + Math.sin(f * 32)) + 0.23 * j;
      air.motes.put(x + dx, y + 2.9 * (f - 0.36), z, 0.25, 0.3, 0.71, i, 0.97, 2.46, 4.61);
    }
    air.motes.put(x, y, z, 1.74, 1.8, 0.09, i, 0.22, 0.78, 2.4);
  }
}

export function siege(b: Battle, dt: number, camera: T.PerspectiveCamera, flock: Flock, creatures: Creatures, air: Air, jets: Streams) {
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
      plume(jets, air, mouth, w.blast, 1 - w.attack, t, true);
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
    plume(jets, air, mouth, b.fire, b.breath / 0.91, t, false);
  }
  if (b.stopped) fork(b, camera, air);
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
