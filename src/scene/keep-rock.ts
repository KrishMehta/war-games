import * as T from 'three';

import { ease, TAU } from '../sim/course';
import { footing, keepRadius } from '../sim/keep';
import type { Ground, Obstacle } from '../sim/land';
import { noise } from '../sim/rock';
import { atmosphere, finish } from '../world/atmosphere';
import { random } from './kit';

// Keep the scanned stone grain at the same scale as the summit, but attenuate
// it in the mountain air like the distant valley. Some faces are 900 m away.
export function rockMaterial(strata: T.MeshStandardMaterial, clock: T.IUniform) {
  return new T.ShaderMaterial({
    uniforms: { weatherTime: clock, grain: { value: strata.map } },
    vertexShader: /* glsl */ `
      attribute float light;
      varying vec3 vWorld, vNormal;
      varying float vLight;
      void main() {
        vWorld = (modelMatrix*vec4(position,1.)).xyz;
        vNormal = normal;
        vLight = light;
        gl_Position = projectionMatrix*viewMatrix*vec4(vWorld,1.);
      }`,
    fragmentShader: /* glsl */ `
      ${atmosphere}
      uniform sampler2D grain;
      varying vec3 vWorld, vNormal;
      varying float vLight;
      void main() {
        vec3 pos = vWorld*.092 + .11*sin(vWorld.yzx*.34 + vWorld.zxy*.22);
        vec3 n = normalize(vNormal);
        vec3 w = n*n;
        vec3 detail = texture2D(grain,pos.zy).rgb*w.x + texture2D(grain,pos.zx).rgb*w.y +
          texture2D(grain,pos.xy).rgb*w.z;
        vec3 fissures = texture2D(grain,pos.yx*.23+pos.z*vec2(.043,.21)).rgb;
        vec3 face = normalize(cross(dFdx(vWorld),dFdy(vWorld)));
        n = normalize(mix(n, face, .31));
        vec3 light = vec3(.49,.72,1.18)*(.64+.46*n.y)+vec3(1.66,1.11,.67)*max(0.,dot(sun,n));
        vec3 rock = mix(detail,vec3(dot(detail,vec3(.27,.62,.11))),.49);
        vec3 color = rock*light*vLight*(2.04+8.93*fissures.g);
        float haze = .017+.14*smoothstep(75.,580.,length(vWorld-cameraPosition));
        gl_FragColor = vec4(mix(aerialPerspective(color,vWorld),vec3(.113,.167,.237),haze),1.);
        ${finish}
      }`
  });
}

// Interlocking fins narrow at different rates. Each stays inside the same
// height-dependent envelope used for collision and sight lines.
export function crag(p: Obstacle, ground: Ground, floor: number) {
  const cap = footing(p, floor);
  let low = floor;
  for (let i = 0; i < 36; i++) {
    const a = (i * TAU) / 36;
    for (const r of [12, 18, 29, 42, 63, 75]) {
      low = Math.min(low, ground.base(p.x + Math.sin(a) * r, p.z + Math.cos(a) * r));
    }
  }
  const depth = cap - low + 18, seed = p.z * 0.29;
  const points: number[] = [], light: number[] = [], faces: number[] = [];
  const rand = random(37 * p.x);
  const fin = (angle: number, start: number, columns: number, rows: number) => {
    const center = points.length / 3, trunk = !start;
    const pivot = (h: number) => trunk ? 0 : (0.54 + 0.073 * ease((h - start) / 26));
    const c = Math.cos(angle), s = Math.sin(angle);
    const at = keepRadius(p, floor, cap - start) * pivot(start);
    points.push(s * at, cap - start + (trunk ? 0 : 4) - p.y, c * at);
    light.push(0.41);
    for (let row = 0; row <= rows; row++) {
      const drop = start + (row / rows) ** 1.12 * (depth - start);
      for (let i = 0; i < columns; i++) {
        const a = (i * TAU) / columns;
        const x = Math.sin(a), z = Math.cos(a);
        const split = noise(7.2 * x + drop * 0.047 + seed, 7.2 * z - drop * 0.019);
        const ledge = noise(2.7 * z - drop * 0.045, 4 * x + drop * 0.024 + seed);
        const bed = Math.tanh(2.43 * Math.sin(drop * 0.34 + ledge * 3 + z + x * 1.3));
        const h = cap - drop + 4.85 * (ledge - 0.54) + (rand() - 0.5) * 1.35;
        const radius = keepRadius(p, floor, h);
        const joint = 0.11 * (bed - 0.24) + 0.17 * (split - 0.6) + 0.19 * (ledge - 0.6);
        const top = 0.908 + 0.087 * split;
        const growth = ease((drop - start - (trunk ? 8 : 0)) / 19);
        const r = radius * Math.min(0.991, trunk ? top + growth * (0.82 + joint - top) : (0.19 + 0.118 * growth + 0.306 * joint));
        const k = points.length / 3, n = i + 1 === columns ? k - i : k + 1;
        const x0 = radius * pivot(drop);
        points.push(x0 * s + r * x, h - p.y, x0 * c + r * z);
        light.push((0.52 + split * 0.42 + bed * 0.15 + rand() * 0.21) * (row === 0 ? 0.83 : 1));
        if (!row) faces.push(center, k, n);
        else faces.push(k, n, k - columns, n, n - columns, k - columns);
      }
    }
  };
  fin(0, 0, 44, Math.ceil(depth / 4.76));
  for (let i = 0; i < 9; i++) {
    const start = 3 + rand() ** 1.7 * Math.min(65, depth * 0.47);
    fin((i + rand() * 0.44) * TAU / 9, start, 9, Math.ceil((depth - start) / 8.5));
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  geometry.setAttribute('light', new T.Float32BufferAttribute(light, 1));
  geometry.setIndex(faces);
  geometry.computeVertexNormals();
  return geometry;
}
