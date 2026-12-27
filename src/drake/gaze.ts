import { Color } from 'three';

import { V } from '../scene/kit';
import { ease } from '../sim/course';
import type { Studio } from './anatomy';
import type { Point3 } from './loft';
import { fit, form, patch, shade, type Form } from './cranium';

/** Carve back the facial surface where it meets the recessed eye socket. */
export function socket(shape: Form, p: Point3) {
  const sign = Math.sign(p[0]);
  const dx = Math.abs(p[0]) - 0.712,
    dz = p[2] - 6.469;
  if (Math.abs(dx) > 0.62 || Math.abs(dz) > 0.61) return;
  const x = 0.725 * dx - 0.689 * dz;
  const y = p[1] - (shape.young ? 5.972 : 6.022) - (x * shape.tilt) / (0.242 * shape.eye);
  const r = Math.hypot(x / (0.32 * shape.eye), y / (shape.young ? 0.297 : 0.207));
  const carve = ease((1.38 - r) / 0.66) * Math.max(0, 0.689 * dx + 0.725 * dz + 0.147);
  p[0] -= sign * carve * 0.689;
  p[2] -= carve * 0.725;
}

/** The lids and iris share a moving rim. As the eye closes, the outer edge
 * stays on the skull and carries the loose tissue across the cornea. */
export function gaze(s: Studio, side: number) {
  const { hide, fire, full, spec } = s,
    shape = form(spec);
  const { young, eye, tilt } = shape;
  const half = 0.242 * eye,
    height = (young ? 0.169 : 0.107) * eye,
    level = young ? 5.972 : 6.022;
  const lid = full ? s.art.add(fit(shape, [side * 0.712, level, 6.469]), s.head, 'Blink') : s.head;
  if (full) s.eyes.push(lid);
  function place(x: number, y: number, d: number): Point3 {
    const along = x * half,
      dy = tilt * x + height * y;
    const depth = d - (young ? 0.053 : 0.026) + eye * (0.052 - 0.068 * x * x - 0.039 * y * y) - 0.21 * dy;
    return [side * (0.712 + 0.725 * along + 0.689 * depth), level + dy, 6.469 - 0.689 * along + 0.725 * depth];
  }
  const open = young
    ? 0.96
    : spec.name === 'Aotrom' || spec.name === 'Glane'
      ? 0.738
      : spec.name === 'Cuir' || spec.name === 'Baide'
        ? 0.666
        : spec.name === 'Tairn' || spec.name === 'Sgaeyl'
          ? 0.496
          : 0.562;
  const heightAt = (x: number, sign: number) =>
    Math.max(0.0001, 1 - x * x) ** (young ? 0.621 : 0.68) * (sign > 0 ? open : young ? 0.94 : 0.965);
  const w = full ? 32 : 8,
    h = full ? 16 : 4;
  const iris = new Color(spec.iris),
    tone = new Color();
  for (let i = 0; i <= h; i++) {
    const v = (2 * i) / h - 1;
    for (let j = 0; j <= w; j++) {
      const x = (2 * j) / w - 1,
        y = heightAt(x, v) * v;
      const a = x * (young ? 1.154 : 1.796) + (young ? 0.178 : 0.26),
        b = y * (young ? 0.978 : 0.895) + 0.051 * x + 0.031;
      if (full) {
        s.cornea.push(a * side, b, v, young ? 1 : 0);
        tone.copy(iris);
      } else
        tone
          .copy(iris)
          .multiplyScalar(
            (0.021 + 0.48 * ease(Math.abs(x) * (young ? 2.1 : 4)) * ease((1 - Math.abs(x)) * 2)) *
              (1 - 0.56 * Math.abs(v))
          );
      // At flight distance the eye itself folds into the skin, replacing the lids.
      const depth = full ? 0 : 0.056 - 0.136 * (x ** 6 + v ** 6);
      const k = fire.add(V(...place(1.025 * x, 1.058 * y, depth)), tone, lid, a * side, b);
      if (i && j) patch(fire, k, w, side > 0);
    }
  }
  if (!full) return;
  // The outer fold turns into the bony cheek. Pigment darkens toward the
  // contact crease so the silhouette survives reduced shadow resolution.
  const rows = [
    [0.984, 0.969, -0.016, 1, 0.42],
    [1.016, 1.043, 0.018, 0.953, 0.19],
    [1.053, 1.19, 0.039, 0.627, 0.62],
    [1.14, 1.415, 0.047, 0.328, 1.01],
    [1.24, 1.57, 0.035, 0.124, 0.84],
    [1.34, 1.712, 0.019, 0.026, 0.53],
    [1.51, 1.968, 0.013, 0, 0.84],
    [1.74, 2.43, -0.086, 0, 0.72]
  ];
  const n = 72;
  for (let i = 0; i < rows.length; i++) {
    const [rx, ry, depth, weight, light] = rows[i];
    const first = hide.pos.length / 3;
    for (let j = 0; j <= n; j++) {
      const angle = (j * Math.PI * 2) / n;
      const x = Math.cos(angle),
        sign = Math.sin(angle) >= 0 ? 1 : -1,
        y = sign * heightAt(x, sign);
      const p = place(x * rx, y * ry, depth + (ry - 1) * (young ? 0.012 : 0.039));
      const rim = young ? 0.457 + 0.287 * y : 0.232 - 0.193 * y;
      const color = shade(i < 2 ? 0x190f0d : spec.hide, spec.plate, rim, light);
      const k = hide.add(V(...p), color, [s.head, lid, weight], x * rx * 0.582, y * ry * 0.264);
      if (i && j) patch(hide, k, n, side < 0);
    }
    hide.seams.push([first, first + n]);
  }
}
