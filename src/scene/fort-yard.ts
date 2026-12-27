import { PI, TAU } from '../sim/course';
import type { Lodge } from './keep-masonry';
import type { XYZ } from './kit';

const pale = 1, paving = 8, iron = 9, bronze = 10, boards = 13;

// Set stones into the ground plane. The channels lead to the three doors
// and the eight points mark the wind directions on the landing square.
export function landingSquare(l: Lodge) {
  const path = (x: number, z: number, w: number, d: number, slot: number, gain: number, h: number) => {
    const a = x - w / 2, b = x + w / 2, near = z + d / 2, far = z - d / 2;
    l.face([a,h,near], [b,h,near], [b,h,far], [a,h,far], slot, gain, w / 4, d / 4);
  };
  for (const x of [-14, 0, 14]) {
    const entry = !x;
    path(x, entry ? 14 : 7, 4.1, entry ? 34 : 20, pale, 0.81, 0.021);
    for (const side of [-1, 1]) {
      path(x + 2.2 * side, entry ? 14 : 7, 0.29, entry ? 34 : 20, paving, 0.4, 0.023);
    }
  }
  for (const z of [-1.2, 17]) {
    path(0, z, 31, 2, pale, 0.8, 0.027);
    for (const side of [-1, 1]) path(0, z + side * 1.14, 31, 0.28, paving, 0.39, 0.029);
  }
  const p = (a: number, r: number): XYZ => [Math.sin(a) * r, 0.055, Math.cos(a) * r + 8];
  for (let i = 0; i < 64; i++) {
    const a = i * TAU / 64, b = a + TAU / 64;
    const band = (r: number, s: number, slot: number, gain: number) =>
      l.face(p(a,r), p(b,r), p(b,s), p(a,s), slot, gain);
    band(7.97, 7.73, paving, 0.38);
    band(7.73, 6.74, i % 4 ? pale : bronze, i % 2 ? 0.84 : 1.1);
    band(6.74, 6.49, bronze, 0.65);
    band(6.49, 0, paving, 0.47);
  }
  const tip = (a: number, r: number): XYZ => {
    const [x,,z] = p(a, r);
    return [x, 0.079, z];
  };
  for (let i = 0; i < 8; i++) {
    const a = i * PI / 4, end = tip(a, i % 2 ? 4.78 : 6.24);
    const root = tip(a, 0);
    l.face(tip(a - PI / 8, 1.8), root, end, end, pale, 1.22);
    l.face(root, tip(a + PI / 8, 1.8), end, end, bronze, 0.76);
  }
  l.drum(0, 8, 16, 0.089, 0.066, 1.12, 1.08, bronze);
  l.drum(0, 8, 16, 0.158, 0.014, 0.86, 0.85, paving, 0.55);
}

// The last wagon has been stripped and left behind, with only its iron
// tyres, open frame and traces. All surfaces share the garrison draw.
export function handcart(l: Lodge) {
  const plank = (x: number, y: number, z: number, w: number, h: number, d: number, tile = boards) =>
    l.block(0, z + 13, y, w, h, d, tile, 0.73, 11 + x);
  plank(0, 0.86, 0, 2.41, 0.14, 3.46);
  plank(0, 0.64, -0.2, 3.25, 0.17, 0.2, iron);
  for (const side of [-1, 1]) {
    plank(side * 0.95, 0.79, 2.45, 0.13, 0.13, 5.09);
    plank(side * 0.94, 0, 1.57, 0.18, 0.8, 0.16);
    for (const z of [-1.6, 0.62, 1.61]) plank(side * 1.11, 0.84, z, 0.11, 1.08, 0.13, iron);
    for (let i = 0; i < 3; i++) {
      plank(side * 1.2, 1 + i * 0.32, 0, 0.08, 0.21, 3.31);
      plank(0, 1 + i * 0.32, side * 1.71, 2.42, 0.21, 0.09);
    }
    const rim = (a: number, r: number, offset = 0): XYZ =>
      [11 + side * (1.48 + offset), 0.75 + Math.cos(a)*r, 12.8 + Math.sin(a)*r];
    for (let i = 0; i < 16; i++) {
      const a = i * PI / 8, b = a + PI / 8;
      l.face(rim(a,0.75), rim(b,0.75), rim(b,0.63), rim(a,0.63), boards);
      l.face(rim(a,0.75), rim(a,0.75,-0.15), rim(b,0.75,-0.15), rim(b,0.75), iron);
      if (!(i % 2)) l.face(rim(a-0.053,0.67), rim(a+0.053,0.67), rim(a+0.26,0.09), rim(a-0.26,0.09), boards);
    }
  }
}
