import * as T from 'three';

import { blade, wing } from '../emblem';
import { dragons, type Dragon } from '../drake/bonds';
import { Shell } from '../drake/loft';
import { clamp, ease } from '../sim/course';
import { distance } from '../sim/land';
import type { Match } from '../sim/match';
import type { Flock, Mount } from './flock';
import { random, V } from './kit';

// The anonymous opposing patrols wear closed, crested helmets and a split
// red surcoat. None takes a named cadet's portrait or bond.
const patrol = [
  [dragons.Feirge, 0x9c7564, 0xd3a578, 0x4e393b, 0xb56444, 0.94],
  [dragons.Cath, 0x4c555d, 0x969ea7, 0x32363e, 0x697582, 1.01],
  [dragons.Aotrom, 0xa4382d, 0xc97650, 0x62231c, 0xc14a2d, 1.04],
  [dragons.Glane, 0x9c634a, 0xdaa863, 0x4e321e, 0xa45133, 0.98]
] as const;

export function courser(index: number): Dragon {
  const [body, hide, plate, back, wing, scale] = patrol[index - 11];
  return { ...body, hide, plate, back, wing, scale, bulk: 0.91, horn: 0x41322e, tip: 0xdcad72 };
}

export function redGuard(m: Mount, index: number) {
  const body = new Shell();
  const black = 0x171923, red = 0xbb2719, iron = 0x686462, brass = 0xd6ad69;
  const height = 1.43;
  body.ellipsoid([0, 0, 0], [0.69, 0.18, 0.67], 0, black, 10);
  body.ellipsoid([0, 0.35, 0.09], [0.21, 0.39, 0.16], 0, black, 10, [0.29, 0, 0]);
  body.ellipsoid([0, 0.54, 0.126], [0.26, 0.18, 0.21], 0, red, 10);
  body.ellipsoid([0, 0.856, 0.22], [0.134, 0.173, 0.147], 0, iron, 10);
  body.ellipsoid([0, 0.893, 0.292], [0.142, 0.045, 0.088], 0, black, 8);
  body.ellipsoid([0, 1, 0.17], [0.046, 0.091, 0.237], 0, index % 2 ? red : brass, 9, [0.21, 0, 0]);
  for (const k of [-1, 1]) {
    body.sweep([[k * 0.21, 0.12, 0, 0.13], [k * 0.5, -0.13, 0.45, 0.108],
      [k * 0.64, -0.54, 0.25, 0.085]], 7, black, 0);
    body.sweep([[k * 0.19, 0.58, 0.13, 0.083], [k * 0.24, 0.32, 0.27, 0.076],
      [k * 0.16, 0.33, 0.52, 0.044]], 7, black, 0);
    body.ellipsoid([k * 0.224, 0.57, 0.12], [0.12, 0.12, 0.16], 0, iron, 8);
    body.ellipsoid([k * 0.56, -0.117, -0.27], [0.11, 0.35, 0.49], 0, red, 8, [0, 0, k * 0.38]);
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(body.pos, 3));
  geo.setAttribute('color', new T.Float32BufferAttribute(body.color, 3));
  geo.setIndex(body.index);
  geo.computeVertexNormals();
  const rider = new T.Mesh(geo, new T.MeshStandardMaterial({ vertexColors: true }));
  rider.position.set(0, height, -1.04);
  m.beast.bones[m.beast.core].add(rider);
  m.root.name = 'First Wing ' + (index - 10);
}

function weave(fourth: boolean) {
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 288;
  const ctx = canvas.getContext('2d')!;
  const warp = ctx.createLinearGradient(0, 0, 24, 288);
  warp.addColorStop(0, fourth ? '#191e2e' : '#bd191a');
  warp.addColorStop(0.41, fourth ? '#080c17' : '#991114');
  warp.addColorStop(1, fourth ? '#282334' : '#ca2a1b');
  ctx.fillStyle = warp;
  ctx.fillRect(0, 0, 768, 288);
  const thread = ctx.createLinearGradient(0, 0, 0, 288);
  thread.addColorStop(0, fourth ? '#ffdf92' : '#fff2d9');
  thread.addColorStop(0.38, fourth ? '#dc9e46' : '#f4dcc5');
  thread.addColorStop(0.7, fourth ? '#fff2b5' : '#fff5d6');
  thread.addColorStop(1, fourth ? '#d6a053' : '#eeb694');
  const stitch = (path: string, thickness: number) => {
    ctx.strokeStyle = thread;
    ctx.lineWidth = thickness;
    ctx.stroke(new Path2D(path));
  };
  stitch('M768 7H6V281H768', 11);
  stitch('M768 22H21V266H768', 3);
  stitch('M753 24L671 144L753 264', 5);
  stitch('M724 22L640 144L724 266', 2);
  ctx.fillStyle = thread;
  ctx.shadowColor = '#05050c';
  ctx.shadowBlur = 3.5;
  ctx.shadowOffsetY = 3;
  if (fourth) {
    ctx.save();
    ctx.translate(49, 46);
    ctx.scale(1.74, 1.74);
    ctx.fill(new Path2D(wing), 'evenodd');
    ctx.fill(new Path2D(blade), 'evenodd');
    ctx.translate(220, 0);
    ctx.scale(-1, 1);
    ctx.fill(new Path2D(wing), 'evenodd');
    ctx.restore();
    for (const x of [67, 412]) {
      ctx.fill(new Path2D(`M${x} 117l10 26 -10 26 -10 -26Z`));
    }
  }
  for (const x of fourth ? [451, 522] : [49, 178, 307, 436]) {
    const w = fourth ? 88 : 126;
    ctx.fill(new Path2D(`M${x} 42l${w} 102 -${w} 102 ${w - (fourth ? 45 : 78)} -102Z`));
  }
  ctx.shadowColor = 'transparent';
  ctx.setLineDash([6, 4]);
  for (const y of [16, 272]) stitch(`M15 ${y}H767`, 2);
  const fabric = ctx.getImageData(0, 0, 768, 288);
  const rand = random(fourth ? 724 : 421);
  for (let y = 0, k = 0; y < 288; y++) {
    const weft = 0.96 + 0.08 * rand();
    for (let x = 0; x < 768; x++, k += 4) {
      const relief = (0.85 + rand() * 0.32) * ((x + 2*y) % 4 === 1 ? 0.82 : 1.02);
      for (let c = 0; c < 3; c++) fabric.data[k+c] *= weft * relief;
    }
  }
  ctx.putImageData(fabric, 0, 0);
  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// Pin the hoist. Propagate long gusts and shorter ripples with different
// speeds along both hems. Shape the fork before bending to preserve the dye.
export function ripple(g: T.PlaneGeometry, t: number, length: number, width: number) {
  const { position, uv } = g.attributes;
  for (let i = 0; i < position.count; i++) {
    const u = uv.getX(i), v = uv.getY(i) - 0.5;
    const s = u * (1 - 0.183 * (1 - 2*Math.abs(v)));
    const long = 9.3*s - t*5.85 + v*0.76;
    const furl = 18.2*s - t*9.68 + v*1.8;
    const gust = Math.sin(long) * 0.079 + Math.sin(furl) * 0.023;
    const hem = Math.sin(31*s - t*13.8 + v) * 0.011 * s;
    const fold = Math.cos(v*13 - s*2.4 + t*1.92) * 0.052 * Math.sin(s*Math.PI);
    const twist = s * (0.39*Math.cos(furl*0.73) + 0.191*Math.sin(long*0.44));
    const x = length*s*(0.207 + gust + hem) + width*(fold + v*Math.sin(twist));
    const y = width*(v*Math.cos(twist) + s*(0.12*Math.cos(long) + 0.038*Math.sin(furl) - 0.086));
    position.setXYZ(i, x, y, -length*s*(0.948 - Math.abs(gust)*0.43));
  }
  position.needsUpdate = true;
  g.computeVertexNormals();
}

class Colours {
  readonly root = new T.Group();
  private cloth: T.Mesh<T.PlaneGeometry, T.MeshStandardMaterial>;
  constructor(private length: number, private width: number, tex: T.Texture, pole = false) {
    const material = new T.MeshStandardMaterial({
      map: tex, side: T.DoubleSide, roughness: 0.72, emissiveMap: tex,
      emissive: 0xffffff, emissiveIntensity: pole ? 0.45 : 0.64
    });
    this.cloth = new T.Mesh(new T.PlaneGeometry(length, width, pole ? 40 : 20, pole ? 12 : 6), material);
    this.cloth.frustumCulled = false;
    if (pole) {
      const profile = [
        [0,-2.56],[.074,-2.56],[.048,-1.19],[.093,-1.17],[.093,-1.05],[.044,-1.01],
        [.044,.99],[.092,1.03],[.092,1.13],[.045,1.16],[.15,1.31],[0,1.69]
      ].map(([r,y]) => new T.Vector2(r,y));
      const staff = new T.Mesh(new T.LatheGeometry(profile, 10), new T.MeshStandardMaterial({
        color: 0xeac375, emissive: 0x62390c, roughness: 0.29, metalness: 0.67
      }));
      this.root.add(staff);
    }
    this.root.add(this.cloth);
  }

  wave(t: number) {
    ripple(this.cloth.geometry, t, this.length, this.width);
  }
}

const tip = new T.Euler(-0.07, -0.38, -0.158, 'YXZ');

// In flight magnify the distant standard. Keep its socket fixed to the
// saddle even when the report cuts to a close-up far from the player.
export function mountStandard(flag: T.Object3D, seat: T.Object3D, range: number, close: boolean) {
  const scale = close ? 0.72 : 1 + clamp((range - 65) / 390) * 0.86;
  flag.scale.setScalar(scale);
  flag.quaternion.setFromEuler(tip);
  flag.position.set(0, 2.56 * scale, 0).applyQuaternion(flag.quaternion);
  flag.position.x += 0.425;
  flag.position.y -= 0.34;
  flag.position.z -= 0.33;
  seat.localToWorld(flag.position);
  seat.getWorldQuaternion(base);
  flag.quaternion.premultiply(base);
}
const base = new T.Quaternion();

export class Signals {
  readonly root = new T.Group();
  private readonly flag = new Colours(6.47, 2.16, weave(true), true);
  private readonly red = weave(false);
  private readonly pennants = Array.from({ length: 4 }, () => new Colours(5.43, 1.55, this.red));
  private previous?: Match;
  private last = -2;
  private toss = -2;
  private from = V();
  private orientation = new T.Quaternion();

  constructor(scene: T.Scene) {
    this.root.add(this.flag.root, ...this.pennants.map(c => c.root));
    scene.add(this.root);
  }

  get standard() { return this.flag.root.position; }

  parade(leader: Mount | undefined, time: number) {
    const seat = leader?.tack?.seat;
    this.root.visible = !!seat;
    if (!seat) return;
    for (const colour of this.pennants) colour.root.visible = false;
    const flag = this.flag.root;
    flag.position.set(0.73, 2.93, -0.44);
    seat.localToWorld(flag.position);
    seat.getWorldQuaternion(flag.quaternion).multiply(this.orientation.setFromEuler(tip));
    flag.scale.setScalar(1.53);
    this.flag.wave(time);
  }

  update(flock: Flock, match?: Match) {
    this.root.visible = !!match;
    if (!match) return;
    const t = match.time, c = match.carrier;
    const flag = this.flag.root;
    if (this.previous !== match) {
      this.previous = match;
      this.toss = -1;
      this.last = match.holder;
    }
    if (match.holder !== this.last) {
      this.last = match.holder;
      this.from.copy(flag.position);
      this.toss = t;
    }
    const u = clamp((t - this.toss) / 0.83);
    const seat = (match.holder < 0 ? flock.hero : flock.mount(c.index))!.tack!.seat;
    // Fasten the staff to the cantle. Let the cloth trail off the left
    // shoulder so the player can read it even when looking straight ahead.
    mountStandard(flag, seat, distance(match.f, c), match.danger >= 1);
    flag.position.lerp(this.from, 1 - ease(u));
    flag.position.y += 7.3 * Math.sin(u * Math.PI);
    this.flag.wave(t);
    for (const [i, u] of match.rivals.entries()) {
      const r = this.pennants[i];
      r.root.visible = u.visible;
      if (!u.visible) continue;
      const { beast } = flock.mount(u.index)!;
      const spine = beast.bones[beast.core];
      spine.localToWorld(r.root.position.set(0.21, 2.17, -1.28));
      spine.getWorldQuaternion(r.root.quaternion);
      r.root.quaternion.multiply(this.orientation.setFromEuler(tip));
      r.root.scale.setScalar(1 + 0.55 * ease((distance(match.f, u) - 42) / 178));
      r.wave(t + i);
    }
  }
}
