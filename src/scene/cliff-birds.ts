import * as T from 'three';

import { ease, TAU } from '../sim/course';
import { landing } from './field';
import { random, V } from './kit';

// Two small flights leave the crag on opposite sides of the launch.
// Keep them well outside the wing sweep. Only the prologue uses this flock.
const count = 17;
const rand = random(8483);
const paths = Array.from({ length: count }, (_, i) => ({
  near: i < 7,
  row: i < 7 ? i - 3 : i - 11.5,
  spread: (rand() - 0.5) * 6.1,
  lift: (rand() - 0.5) * 4.7,
  delay: rand() * 0.34,
  phase: rand() * TAU,
  size: 0.86 + rand() * 0.24
}));

function geometry() {
  const position: number[] = [], color: number[] = [];
  const white = new T.Color(0xeae1c6), grey = new T.Color(0x948a7a), black = new T.Color(0x272536);
  const part = (g: T.BufferGeometry, tint: T.Color) => {
    const p = (g.index ? g.toNonIndexed() : g).getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      position.push(p.getX(i), p.getY(i), p.getZ(i));
      color.push(tint.r, tint.g, tint.b);
    }
  };
  part(new T.SphereGeometry(1, 7, 5).scale(.074, .08, .265), white);
  part(new T.SphereGeometry(1, 6, 4).scale(.061, .065, .084).translate(0, .044, .206), white);
  part(new T.ConeGeometry(.028, .118, 5).rotateX(Math.PI/2).translate(0, .046, .32), black);
  const feather = (x: number, y: number, z: number, w: number, length: number, angle: number, tint: T.Color) => {
    part(new T.SphereGeometry(1, 5, 3).scale(w, .014, length).rotateY(angle).translate(x,y,z), tint);
  };
  for (const side of [-1, 1]) {
    feather(.043 * side, 0, -.256, .072, .16, -.29 * side, grey);
    // Full shoulders, tapered wrists, separated dark primary tips.
    feather(.211 * side, .014, .018, .128, .232, side * 1.26, white);
    feather(.464 * side, .024, -.012, .094, .24, side * 2.06, white);
    for (let i = 0; i < 6; i++) {
      feather(side * (.443 + .043 * i), .017, -.097 + .014 * i,
        .037, .116 + .031 * i, side * (2.72 - .132 * i), i < 3 ? grey : black);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(color, 3));
  g.computeVertexNormals();
  return g;
}

const pos = V(), delta = V(), matrix = new T.Object3D();

function trajectory(i: number, time: number, p: T.Vector3) {
  const { near, row, spread, lift, phase, delay } = paths[i];
  const t = Math.max(0, time - delay);
  const s = t * ease(t / .52);
  const weave = Math.sin(phase + t * 1.39);
  p.set(
    near ? 10.4 + s * 6.97 + spread : 18.6 + s * 10.42 + spread,
    near ? -4 + s * (10.8 - .73*s) + lift : -3.1 + s * 8.63 + lift,
    near ? 20 + s * (7.3 + .41*s) : -11.4 + s * 4.27
  );
  p.z += row * (1.26 + .34 * s) + weave;
  p.y += weave * .67;
  return p;
}

export function cliffBirds() {
  const mesh = new T.InstancedMesh(geometry(), new T.MeshStandardMaterial({
    vertexColors: true, flatShading: true, roughness: 0.86
  }), count);
  mesh.name = 'Cliff birds';
  mesh.frustumCulled = mesh.visible = false;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  const bends = new T.InstancedBufferAttribute(new Float32Array(count * 2), 2).setUsage(T.DynamicDrawUsage);
  mesh.geometry.setAttribute('bend', bends);
  mesh.material.onBeforeCompile = shader => {
    shader.vertexShader = 'attribute vec2 bend;\n' + shader.vertexShader.replace('#include <begin_vertex>', /* glsl */ `
      vec3 transformed = position;
      float span = max(0.,abs(position.x)-.074);
      float wrist = max(0.,span-.30);
      vec2 wing = (span-wrist)*vec2(cos(bend.x),sin(bend.x)) + wrist*vec2(cos(bend.y),sin(bend.y));
      transformed.x += sign(position.x)*(wing.x-span);
      transformed.y += wing.y;
      transformed.z -= .22*wrist*max(0.,sin(bend.x));
    `);
  };
  const update = (t: number, active: boolean) => {
    mesh.visible = active && t > 0 && t < 5.46;
    if (!mesh.visible) return;
    for (let i = 0; i < count; i++) {
      const { phase, delay, size } = paths[i];
      const s = Math.max(0, t - delay);
      trajectory(i, t, pos);
      trajectory(i, t + .025, delta).sub(pos);
      const glide = ease((s - 1.07) / .67) * ease((Math.sin(s * 2 + phase) + .42) * 2);
      const beat = s * 21.72 + phase;
      const roll = .39 * Math.cos(s * 2.04 + phase);
      matrix.rotation.set(-Math.atan2(delta.y, Math.hypot(delta.x, delta.z)),
        Math.atan2(delta.x, delta.z), roll, 'YXZ');
      matrix.position.copy(pos).add(landing);
      matrix.position.y -= .045 * Math.sin(beat) * (1 - glide);
      matrix.scale.setScalar(size * ease(s / .26) * ease((5.46 - t) / .47));
      matrix.updateMatrix();
      mesh.setMatrixAt(i, matrix.matrix);
      bends.setXY(i, .16 + .71 * Math.sin(beat) * (1 - glide), -.09 + .93 * Math.sin(beat - .49) * (1 - glide));
    }
    mesh.instanceMatrix.needsUpdate = bends.needsUpdate = true;
  };
  return { mesh, update };
}
