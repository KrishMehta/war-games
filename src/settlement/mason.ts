import * as T from 'three';

import { TAU } from '../sim/course';
import { town } from '../sim/town';
import { V, type XYZ } from '../scene/kit';

export type P = XYZ;
export const stone = 0, limestone = 1, slit = 3, lancet = 4, slate = 5, gate = 6, vault = 8,
  brass = 10, black = 13, cavity = 14, wood = 16, cobbles = 17, strata = 18, verdigris = 19,
  lamp = 20, canvas = 21, soil = 22, panel = 24, door = 29, seal = 32, clock = 34;

// Districts are batched by distance. The smaller joinery lives after the
// silhouette triangles in the same index buffer, so both levels use one draw.
export class Mason {
  private positions: number[] = [];
  private tiles: number[] = [];
  private colors: number[] = [];
  private coarse: number[] = [];
  private fine: number[] = [];
  private tint = new T.Color();
  private x = 0;
  private z = 0;
  private c = 1;
  private s = 0;
  detail = false;

  place(x = 0, z = 0, angle = 0) {
    this.x = x;
    this.z = z;
    this.c = Math.cos(angle);
    this.s = Math.sin(angle);
  }

  at(x: number, y: number, z: number): P {
    return [this.x + this.c * x + this.s * z, y, this.z + this.c * z - this.s * x];
  }

  quad(a: P, b: P, c: P, d: P, slot: number, tint = 0xffffff, u = 1, v = 1, shade = 1) {
    const start = this.positions.length / 3;
    this.tint.setHex(tint).multiplyScalar(shade);
    const n = c === d ? 3 : 4;
    for (let i = 0; i < n; i++) {
      const [x, y, z] = i === 0 ? a : i === 1 ? b : i === 2 ? c : d;
      this.positions.push(this.x + this.c * x + this.s * z, y, this.z + this.c * z - this.s * x);
      this.tiles.push(i === 1 || i === 2 ? (n === 3 && i === 2 ? 0.5 : 1) * u : 0, i >= 2 ? v : 0, slot);
      this.colors.push(this.tint.r, this.tint.g, this.tint.b);
    }
    const indices = this.detail ? this.fine : this.coarse;
    indices.push(start, start + 1, start + 2);
    if (n === 4) indices.push(start, start + 2, start + 3);
  }

  front(x: number, y: number, z: number, w: number, h: number, slot: number, tint = 0xffffff, u = 1, v = 1) {
    const d = w * 0.5;
    this.quad([x-d,y,z], [x+d,y,z], [x+d,y+h,z], [x-d,y+h,z], slot, tint, u, v);
  }

  box(x: number, y: number, z: number, w: number, h: number, d: number, slot: number, tint = 0xffffff) {
    this.taper(x, y, z, w, h, d, w, d, slot, tint);
  }

  taper(x: number, y: number, z: number, w: number, h: number, d: number, tw: number, td: number,
    slot: number, tint = 0xffffff) {
    const corners = (w: number, d: number, y: number): P[] =>
      [[x-w/2,y,z+d/2], [x+w/2,y,z+d/2], [x+w/2,y,z-d/2], [x-w/2,y,z-d/2]];
    const low = corners(w, d, y), high = corners(tw, td, y + h);
    const v = Math.max(.08, h / 5);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      this.quad(low[i], low[j], high[j], high[i], slot, tint, Math.max(.08, (i%2 ? d : w) / 5), v);
    }
    this.quad(high[0], high[1], high[2], high[3], slot, tint, tw / 4, td / 4);
    this.quad(low[3], low[2], low[1], low[0], slot, tint, w / 4, d / 4, .42);
  }

  drum(x: number, y: number, z: number, radius: number, top: number, h: number, sides: number,
    slot: number, tint = 0xffffff, phase = 0) {
    const point = (a: number, r: number, y: number): P => [x + Math.sin(a) * r, y, z + Math.cos(a) * r];
    const pole: P = [x,y+h,z];
    for (let i = 0; i < sides; i++) {
      const a = TAU*i/sides + phase, b = TAU*(i+1)/sides + phase;
      const p = point(a, radius, y), q = point(b, radius, y);
      const l = top ? point(a, top, y+h) : pole, r = top ? point(b, top, y+h) : pole;
      this.quad(p, q, r, l, slot, tint, Math.max(.15, radius*TAU/sides/4), Math.max(.12, h/5));
      if (top) this.quad(l, r, pole, pole, slot, tint);
    }
  }

  beam(a: P, b: P, width: number, slot = wood, tint = 0xffffff, depth = width) {
    const length = V().fromArray(b).sub(V().fromArray(a));
    const axis = Math.abs(length.y) > .93 * length.length() ? V(0,0,1) : V(0,1,0);
    const side = V().crossVectors(length, axis).normalize().multiplyScalar(width / 2);
    const up = V().crossVectors(side, length).normalize().multiplyScalar(depth / 2);
    const cap = (p: P): P[] => [[-1,1],[1,1],[1,-1],[-1,-1]].map(([s, u]) =>
      [p[0] + side.x*s + up.x*u, p[1] + side.y*s + up.y*u, p[2] + side.z*s + up.z*u]);
    const l = cap(a), r = cap(b);
    const repeat = length.length() / 5;
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      this.quad(l[i], r[i], r[j], l[j], slot, tint, repeat, .14);
    }
    this.quad(l[0], l[1], l[2], l[3], slot, tint, .12, .12);
    this.quad(r[0], r[1], r[2], r[3], slot, tint, .12, .12);
  }

  mesh(name: string, material: T.Material) {
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('tile', new T.Float32BufferAttribute(this.tiles, 3));
    geometry.setAttribute('tint', new T.Float32BufferAttribute(this.colors, 3));
    geometry.userData.coarse = this.coarse.length;
    geometry.setIndex(this.coarse.concat(this.fine));
    geometry.computeBoundingSphere();
    const mesh = new T.Mesh(geometry, material);
    mesh.position.y = town.y;
    mesh.name = name;
    return mesh;
  }
}
