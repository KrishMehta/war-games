import * as T from 'three';

import { blade, wing } from '../emblem';
import { dragons, type Dragon } from '../drake/bonds';
import { Shell } from '../drake/loft';
import { clamp, ease } from '../sim/course';
import { distance, translate } from '../sim/land';
import type { Match } from '../sim/match';
import type { Flock, Mount } from './flock';
import { V } from './kit';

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
  ctx.fillStyle = fourth ? '#11121d' : '#a3120f';
  ctx.fillRect(0, 0, 768, 288);
  ctx.strokeStyle = fourth ? '#ffcd6f' : '#ffdead';
  for (const y of [9, 22, 266, 279]) {
    ctx.lineWidth = y === 9 || y === 279 ? 9 : 3;
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(768, y); ctx.stroke();
  }
  ctx.fillStyle = fourth ? '#ffdd8b' : '#ffeece';
  if (fourth) {
    ctx.save();
    ctx.translate(50, 52);
    ctx.scale(1.68, 1.68);
    ctx.fill(new Path2D(wing), 'evenodd');
    ctx.fill(new Path2D(blade), 'evenodd');
    ctx.translate(220, 0);
    ctx.scale(-1, 1);
    ctx.fill(new Path2D(wing), 'evenodd');
    ctx.restore();
  }
  for (const x of fourth ? [473, 506] : [55, 142, 229, 316]) {
    ctx.beginPath();
    ctx.moveTo(x, 28); ctx.lineTo(x + 133, 144); ctx.lineTo(x, 260);
    ctx.lineTo(x + 66, 144); ctx.closePath(); ctx.fill();
  }
  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

class Colours {
  readonly root = new T.Group();
  private cloth: T.Mesh<T.PlaneGeometry, T.MeshStandardMaterial>;
  constructor(private length: number, private width: number, tex: T.Texture, pole = false) {
    const material = new T.MeshStandardMaterial({
      map: tex, side: T.DoubleSide, roughness: 0.86, emissiveMap: tex,
      emissive: 0xffffff, emissiveIntensity: pole ? 0.62 : 0.52
    });
    this.cloth = new T.Mesh(new T.PlaneGeometry(length, width, 24, 6), material);
    this.cloth.frustumCulled = false;
    if (pole) {
      const staff = new T.Mesh(new T.CylinderGeometry(0.038, 0.053, 3.76, 9),
        new T.MeshStandardMaterial({ color: 0xd6b565, roughness: 0.31, metalness: 0.58 }));
      staff.position.y = -0.69;
      this.root.add(staff);
    }
    this.root.add(this.cloth);
  }

  wave(t: number) {
    const g = this.cloth.geometry;
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const s = g.attributes.uv.getX(i);
      const v = g.attributes.uv.getY(i) - 0.5;
      const cut = Math.max(s - 0.71, 0) * (1 - Math.abs(v) * 2);
      const ripple = 0.117 * Math.sin(14 * s - t * 9.23 + v) + 0.062 * Math.cos(28 * s - t * 12.73 + 2 * v);
      p.setXYZ(i, this.length * s * (0.15 + ripple), this.width * (v + 0.18 * s * Math.cos(s * 6 - t * 4.9)),
        -(s - 0.71 * cut) * this.length);
    }
    p.needsUpdate = true;
    g.computeVertexNormals();
  }
}

const tip = new T.Euler(-0.07, -0.38, -0.158, 'YXZ');

export class Signals {
  readonly root = new T.Group();
  private readonly flag = new Colours(6.1, 2.03, weave(true), true);
  private readonly red = weave(false);
  private readonly pennants = Array.from({ length: 4 }, () => new Colours(4.9, 1.13, this.red));
  private previous?: Match;
  private last = -2;
  private toss = -2;
  private from = V();
  private top = V();
  private orientation = new T.Quaternion();

  constructor(scene: T.Scene) {
    this.root.add(this.flag.root, ...this.pennants.map(c => c.root));
    scene.add(this.root);
  }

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
    this.top.set(0.85, 2.18, -0.35);
    seat.localToWorld(this.top);
    seat.getWorldQuaternion(flag.quaternion);
    this.orientation.setFromEuler(tip);
    flag.quaternion.multiply(this.orientation);
    flag.position.copy(this.from).lerp(this.top, ease(u));
    flag.position.y += 7.3 * Math.sin(u * Math.PI);
    flag.scale.setScalar(1 + clamp((distance(match.f, c) - 65) / 390) * 0.86);
    this.flag.wave(t);
    for (const [i, u] of match.rivals.entries()) {
      const r = this.pennants[i];
      r.root.visible = u.visible;
      r.root.position.copy(translate(u, u.yaw, -1.25, 0, 2.37));
      r.root.rotation.set(-u.pitch, Math.PI - u.yaw, u.roll, 'YXZ');
      r.wave(t + i);
    }
  }
}
