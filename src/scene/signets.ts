import { clamp, ease, mix, PI, TAU, type Point } from '../sim/course';
import { bearing, distance, towers, translate } from '../sim/land';
import type { Match, Wingman } from '../sim/match';
import type { Body } from '../sim/navigation';
import type { Air } from './air';
import { random } from './kit';

type Tint = [number, number, number];
const gold: Tint = [3.75, 1.74, 0.29], blue: Tint = [0.42, 1.97, 3.75];
const frost: Tint = [1.02, 2.53, 3.98], silver: Tint = [1.23, 1.69, 2.25];
const red: Tint = [3.63, 0.47, 0.07], lilac: Tint = [1.62, 0.65, 2.95];
const rand = random(192);
const seeds = Array.from({ length: 72 }, () => ({
  angle: rand()*TAU, height: rand()*2 - 1, speed: 0.45 + rand(), size: 0.14 + 0.53*rand() ** 2
}));

function glint(a: Air, p: Point, color: Tint, size: number, strength: number) {
  a.motes.put(p.x, p.y, p.z, size, size, strength, 0, ...color);
}

// Debris, ice or sparks leave the moving subject in a short burst.
function burst(a: Air, p: Body, age: number, color: Tint, gain: number, solid = false) {
  const u = ease(age/1.43), fade = gain*(1-ease((age-.39)/1.06));
  if (!fade) return;
  for (const [i, seed] of seeds.entries()) {
    const r = (.56 + u*12)*seed.speed;
    const at = translate(p, p.yaw+seed.angle, r, 0, 2.36 + r*.52*seed.height - 3.52*u*u);
    at.z += Math.cos(p.yaw)*u*9;
    at.x -= Math.sin(p.yaw)*u*9;
    const w = seed.size * .54;
    if (solid && i%3 === 0) {
      a.chips.put(at.x, at.y, at.z, w*.91, w*2.36, .81*fade, i, ...color);
    } else {
      a.motes.put(at.x, at.y, at.z, w, w*.14, fade*.88, i, ...color, Math.sin(p.yaw+seed.angle)*w*2.8,
        seed.height*w*2, -Math.cos(p.yaw+seed.angle)*w*2.8);
    }
  }
}

function ripple(a: Air, p: Body, age: number, color: Tint, gain: number, lift = 0) {
  if (age < 0 || age > 1.18) return;
  const spread = ease(age/1.18), r = 2 + 33*spread;
  const fade = gain * (1 - spread);
  a.ribbons.trace(color, .58 + spread*.95, fade*.76, s => {
    const wave = Math.cos(TAU*s) + .17*Math.sin(28*s + age*5);
    return translate(p, p.yaw + (s-.5)*3.72, r, 0, 2 + lift + r*.28*wave);
  }, 68);
  for (let i = -10; i <= 10; i++) {
    const v = translate(p, p.yaw + i*.169, r, 0, 2+lift-r*.28*Math.cos(i*.3));
    a.plume.put(v.x, v.y, v.z, 4 + r*.21, 3.19, .24*fade, i, .56, .78, .94);
  }
}

function wraps(a: Air, p: Body, age: number, tint: Tint, strength: number, dark = false) {
  const phase = age * (dark ? 2.19 : 4.85);
  for (const side of [-1, 1]) {
    const at = (s: number) => {
      const angle = 5.9*s - phase;
      const r = (4.9 - 3.7*s)*side;
      return translate(p, p.yaw, 5 - s*17, r*Math.cos(angle), 1.83 + r*.57*Math.sin(angle));
    };
    a.ribbons.trace(tint, dark ? 1.83 : .48, strength*(dark ? -1.13 : .71), at, 68);
    if (!dark) continue;
    for (let j = 0; j < 22; j++) {
      const v = at(j/22);
      a.plume.put(v.x, v.y, v.z, 4.7, 3.42, strength*.47*Math.sin(PI*j/22), j, .005, .004, .018);
    }
  }
}

// Sight and mind powers touch only visible riders. Never consult the
// hiding place or aim a cue at a watch before the player signals one.
function inView(m: Match, p: Wingman) {
  return p.visible && distance(m.f,p) < 575 && m.land.visible(m.f,p);
}

function insight(a: Air, f: Body, age: number, color: Tint, gain: number, outward: boolean) {
  const open = ease(age/1.42);
  for (const side of [-1, 1]) {
    a.ribbons.trace(color, .54, gain, s => {
      const u = outward ? open : 1-open;
      const y = Math.sin(PI*s);
      return translate(f, f.yaw, -3 + 23*u + 9*s, side*(.92 + 12*u + y*3), 2.88 + s*2.94 - 3.1*y);
    });
  }
}

function castPower(m: Match, a: Air, pole: Point, gain: number) {
  const cast = m.cast!;
  const { f, carrier } = m;
  const t = m.time - cast.at;
  const onset = ease((t+.07)/.19)*gain;
  const flash = onset*(1-ease((t-.68)/1.31));
  const sustain = (duration: number) => (.62*flash + .38*onset)*(1-ease(t-duration+1));
  const index = f.index;
  if (index === 0) {
    // Twin bond. Paired pressure waves and sparks on the routed patrol.
    ripple(a, f, t, gold, gain);
    ripple(a, f, t-.29, silver, gain*.72, 1.11);
  } else if (index === 1 && flash) {
    // Retrieval follows the actual cloth, even when it moves across the nose.
    const u = ease(t/1.24);
    for (const side of [-1,1]) {
      a.ribbons.trace(side > 0 ? blue : gold, .54, flash, s => {
        const angle = s*9.3 + t*6.2;
        const r = 1.21*side*Math.sin(PI*s);
        const k = mix(1, .42, u)*s;
        return { x: mix(pole.x,cast.from.x,k)+r*Math.sin(angle),
          y: mix(pole.y,cast.from.y+3,k) + r*Math.cos(angle) + 4.1*Math.sin(k*PI),
          z: mix(pole.z,cast.from.z,k) };
      });
    }
    glint(a, pole, gold, 2.37, flash*.67);
  } else if (index === 2 && t < 11) {
    burst(a, f, t, frost, gain, true);
    for (const p of m.rivals) {
      if (!inView(m,p)) continue;
      for (const side of [-1, 1]) {
        for (let i = 0; i < 11; i++) {
          const u = (i/11+t*.65)%1;
          const v = translate(p, p.yaw, -u*14, side*(5+u*3), 1.45+seeds[i].height-u*2);
          a.plume.put(v.x, v.y, v.z, 4.6, 1.9, .53*(1-u)*sustain(11), i, .48, .86, 1.31);
          a.chips.put(v.x, v.y, v.z, .36, .76, .9*(1-u)*sustain(11), i, ...frost);
        }
      }
    }
  } else if (index === 3 && flash) {
    wraps(a, f, t, gold, flash);
    for (const p of cast.targets) if (inView(m,p)) burst(a, p, t, gold, gain, true);
  } else if (index === 4) {
    ripple(a, f, t, red, gain);
    burst(a, f, t, red, gain);
  } else if ((index === 5 || index === 10) && t < (index === 5 ? 6 : 16)) {
    const far = index === 10, color = far ? gold : lilac;
    if (flash) insight(a, f, t, color, flash, far);
    for (const p of far ? m.rivals : cast.targets) {
      if ((far && p.role !== 'guard') || !inView(m,p)) continue;
      // A short tail makes the heading legible in the distance.
      a.ribbons.trace(color, far ? .91 : .52, sustain(far ? 16 : 6), s =>
        translate(p, p.yaw, -3-19*s, 0, 2.31 - s*19*Math.sin(p.pitch)), 23);
    }
  } else if (index === 6 && flash) {
    insight(a, f, t, silver, flash, false);
    burst(a, carrier, t, lilac, gain);
  } else if (index === 7 && t < 10) {
    const k = sustain(10);
    for (const side of [-1,1]) {
      for (const y of [0, .68, 1.36]) {
        a.ribbons.trace(blue, .72, k*(.66-.24*y), s =>
          translate(carrier, carrier.yaw, 9-19*s, side*(2+11*Math.sin(s*PI)), y+3.47*Math.sin(PI*s)));
      }
    }
  } else if (index === 8 && m.hidden) {
    wraps(a, carrier, t, lilac, sustain(8), true);
    if (carrier !== f && flash) wraps(a, f, t, lilac, flash, true);
  } else if (index === 9 && t < 10) {
    // Rally. Three swept feathers on each escort's wake.
    for (const p of m.escort) {
      if (!inView(m,p)) continue;
      for (const side of [-1, 1]) {
        for (let j = 0; j < 3; j++) {
          a.ribbons.trace(gold, .63, sustain(10), s => translate(p, p.yaw, -1-j*2-s*6, side*(1+s*(6-j)), 3-s*2), 14);
        }
      }
    }
  }
  if ((index === 0 || index === 4) && flash) {
    for (const p of cast.targets) if (inView(m,p)) burst(a, p, t, index === 0 ? gold : red, gain);
  }
}

export function flightEffects(m: Match, air: Air, pole: Point, reduced: boolean) {
  if (m.result || m.drill || (m.rescue && !m.rescue.safe)) return;
  const gain = reduced ? .26 : .93;
  if (m.cast && m.time - m.cast.at < 16) castPower(m, air, pole, gain);
  if (m.response) {
    const age = m.time - m.response.at;
    const opponent = m.response.intercepted;
    if (age < 1.42) {
      if (opponent && inView(m,opponent)) burst(air, opponent, age, red, gain, true);
      ripple(air, m.f, age, opponent ? silver : gold, gain);
    }
  }
  if (m.signalAge >= 1.47) return;
  // The relay is always the same colour, including a mistaken call.
  const u = clamp(m.signalAge / 1.47), heading = bearing(m.f,towers[m.signal]);
  const fade = gain*(1-ease((u-.38)/.6));
  const where = (s: number) => translate(m.f, heading, 6 + 56*s, 2.8 + 12*s, 2 + 21*Math.sin(PI*s*.84));
  const flare = where(u);
  air.ribbons.trace(blue, .95, fade, s => where(u*(.21+.79*s)), 36);
  glint(air, flare, silver, 2.96, fade);
  glint(air, flare, blue, 8.3, fade*.38);
  for (let i = 1; i <= 7; i++) {
    const p = where(u*(1-i*.084));
    air.plume.put(p.x, p.y, p.z, 2+i*.28, 1.26, fade*(8-i)*.062, i, .38, .57, .75);
  }
}
