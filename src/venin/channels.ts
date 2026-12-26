import * as T from 'three';

import { V } from '../scene/kit';
import { clamp, ease, mix, TAU, type Point } from '../sim/course';

// A single transparent pass carries all the flowing threads and break rings.
// Width is measured in metres, then widened very slightly in the distance so
// that a thin pulse cannot flicker between adjacent pixels during a dive.
const vertex = /* glsl */ `
  attribute vec3 direction;
  attribute vec4 light;
  attribute vec2 taper;
  varying vec4 colour;
  varying float distanceAcross;
  void main() {
    vec4 p=modelViewMatrix*vec4(position,1.);
    vec3 ray=mat3(modelViewMatrix)*direction;
    float depth=max(.01,-p.z);
    vec2 line=ray.xy+p.xy*(ray.z/depth);
    vec2 across=vec2(-line.y,line.x)/max(.000001,length(line));
    float width=clamp(taper.y,.0032*depth,.024*depth);
    p.xy+=across*taper.x*width;
    distanceAcross=taper.x;
    colour=light;
    colour.a*=smoothstep(1.3,5.,depth)*min(1.,taper.y/width+.244)*min(1.,1.41*width/taper.y);
    gl_Position=projectionMatrix*p;
  }
`;
const fragment = /* glsl */ `
  varying vec4 colour;
  varying float distanceAcross;
  void main() {
    float d=abs(distanceAcross);
    float core=1.-smoothstep(.016,.21,d);
    float glow=exp(-4.68*d*d)*(1.-smoothstep(.64,1.,d));
    gl_FragColor=vec4(colour.rgb,colour.a*(.27*glow+.79*core));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const maxVertices = 3072;
const attribute = (size: number) =>
  new T.BufferAttribute(new Float32Array(size * maxVertices), size).setUsage(T.DynamicDrawUsage);

export class Channels {
  private readonly position = attribute(3);
  private readonly direction = attribute(3);
  private readonly light = attribute(4);
  private readonly taper = attribute(2);
  private readonly triangles = new T.BufferAttribute(new Uint16Array(maxVertices * 3), 1).setUsage(T.DynamicDrawUsage);
  private readonly geometry = new T.BufferGeometry();
  private readonly mesh: T.Mesh<T.BufferGeometry, T.ShaderMaterial>;
  private readonly last = V();
  private readonly previous = V();
  private n = 0;
  private indices = 0;
  private start = 0;
  private reduced = false;
  constructor(root: T.Group) {
    this.geometry.setAttribute('position', this.position);
    this.geometry.setAttribute('direction', this.direction);
    this.geometry.setAttribute('light', this.light);
    this.geometry.setAttribute('taper', this.taper);
    this.geometry.setIndex(this.triangles);
    this.geometry.setDrawRange(0, 0);
    const material = new T.ShaderMaterial({
      vertexShader: vertex,
      fragmentShader: fragment,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      side: T.DoubleSide
    });
    material.forceSinglePass = true;
    this.mesh = new T.Mesh(this.geometry, material);
    this.mesh.name = 'Sustaining fire';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 21;
    root.add(this.mesh);
  }
  begin(reduced: boolean) {
    this.n = this.indices = this.start = 0;
    this.reduced = reduced;
  }
  private knot(x: number, y: number, z: number, width: number, power: number, blue: number) {
    if (this.n + 2 > maxVertices) return;
    const i = this.n;
    this.n += 2;
    for (let j = i; j < i + 2; j++) {
      this.position.setXYZ(j, x, y, z);
      this.taper.setXY(j, j === i ? -1 : 1, width);
      this.light.setXYZW(j, mix(3.12, 0.19, blue), mix(0.053, 0.988, blue), mix(0.092, 3.783, blue), power);
      if (i > this.start) {
        this.direction.setXYZ(j, x - this.last.x, y - this.last.y, z - this.last.z);
        this.direction.setXYZ(j - 2, x - this.previous.x, y - this.previous.y, z - this.previous.z);
      }
    }
    if (i > this.start) {
      this.triangles.setXYZ(this.indices, i - 2, i - 1, i);
      this.triangles.setXYZ(this.indices + 3, i, i - 1, i + 1);
      this.indices += 6;
      this.previous.copy(this.last);
    } else this.previous.set(x, y, z);
    this.last.set(x, y, z);
  }

  // Thin, twisting roots converge in each hand. Two finer jets continue
  // towards the sky and fade above the caster.
  draw(p: Point, hands: T.Vector3[], t: number, focus: number) {
    const time = this.reduced ? 0 : t;
    for (let i = 0; i < 4; i++) {
      this.start = this.n;
      const s = i % 2 ? -1 : 1;
      const hand = hands[i % 2];
      const phase = i * 2.41 + p.x;
      for (let j = 0; j <= 16; j++) {
        const f = j / 16;
        const a = phase + f * 2.014 + 0.31 * Math.sin(time * 2.52 + phase + f * 5.64);
        const r = (i < 2 ? 2.11 : 1.37) * (1 - f);
        const x = mix(p.x, hand.x, f) + r * Math.sin(a);
        const z = mix(p.z, hand.z, f) + r * Math.cos(a);
        const y = mix(p.y + 0.021, hand.y, f ** 1.61);
        const pulse = 0.31 + 0.53 * (0.5 + 0.5 * Math.cos(10.31 * f - time * 4.39 + phase)) ** 3;
        this.knot(x, y, z, 0.083 + 0.088 * f, 0.46 * focus * pulse, 0);
      }
      if (i >= 2) continue;
      for (let j = 1; j <= 26; j++) {
        const f = j / 26;
        const w = Math.sin(f * Math.PI);
        const a = phase + 6.51 * f - 0.85 * time;
        const x =
          hand.x +
          s * 0.94 * f +
          1.334 * w * Math.sin(a) +
          0.51 * f * Math.sin(6.2 * f - time) +
          w * 0.135 * Math.sin(f * 21 + time * 2.33);
        const z = hand.z + w * Math.cos(a) + f * 0.327 + w * 0.16 * Math.sin(f * 29 - time * 3.12);
        const y = hand.y + f * (6.03 + 0.65 * Math.sin(time * 1.22 + phase));
        const pulse = 0.24 + 0.76 * (0.5 + 0.5 * Math.cos(f * 8.19 - time * 4.21)) ** 3;
        this.knot(x, y, z, 0.114 + 0.233 * w, focus * (1 - ease(f)) * 0.76 * pulse, 0);
      }
    }
  }

  sustain(p: Point, q: Point, id: number, t: number, selected: boolean, visibility: number) {
    const length = Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z);
    if (length < 3 || visibility < 0.01) return;
    const arch = clamp(length * 0.211, 4, 24);
    const time = this.reduced ? 0 : t;
    const turn = time * 0.756 + id * 3.577;
    const pulse = (time * 0.38 + id * 0.314) % 1;
    const power = (selected ? 0.383 : 0.088) * visibility * (this.reduced ? 0.7 : 1);
    for (let strand = 0; strand < (selected && !this.reduced ? 2 : 1); strand++) {
      this.start = this.n;
      for (let i = 0; i <= 48; i++) {
        const u = i / 48,
          f = ease(u),
          wave = Math.sin(u * Math.PI);
        const angle = turn + u * 6.17;
        const curl = 16.02 * u + turn * 1.87;
        const spread = wave * (strand ? 1.27 : 0.32) * clamp(length / 113);
        const x = mix(p.x, q.x, f) + arch * 0.144 * wave * Math.cos(angle) + spread * Math.sin(curl);
        const z = mix(p.z, q.z, f) + arch * 0.154 * wave * Math.sin(angle) + spread * Math.cos(curl);
        const y =
          mix(p.y, q.y, f) + wave * arch * (0.73 + 0.083 * Math.sin(angle * 1.81)) + spread * Math.sin(curl * 0.78);
        const front = 1 - ease(Math.abs(u - pulse) * 8.43);
        const edge = 0.31 + 0.69 * ease(Math.abs(u - 0.5) * 2.3);
        const wake = 0.5 + 0.5 * Math.sin(curl * 1.27 + time);
        const brightness =
          power * (edge + front * (selected ? 1.16 : 1.043)) * (strand ? 0.43 * wake : 0.81 + wake * 0.29);
        const taper = 0.31 + 0.69 * ease(u * 7);
        this.knot(
          x,
          y,
          z,
          taper * ((selected ? 0.379 : 0.267) + front * 0.286) * (strand ? 0.51 : 1),
          brightness,
          ease((u - 0.49) * 2.23)
        );
      }
    }
  }

  break(p: Point, age: number, id: number, camera: T.Camera) {
    const f = clamp(age / 0.737);
    const r = this.reduced ? 5.2 : 0.87 + 11.06 * (1 - (1 - f) ** 2.64);
    const power = (this.reduced ? 0.389 : 1.42) * (1 - ease(f)) * ease(f * 16);
    const m = camera.matrixWorld.elements;
    for (let strand = 0; strand < (this.reduced ? 1 : 2); strand++) {
      this.start = this.n;
      for (let i = 0; i <= 56; i++) {
        const a = (TAU * i) / 56;
        const rad = r * (1 - strand * 0.131 + 0.031 * Math.cos(6 * a + id) + 0.016 * Math.sin(9 * a + id + strand));
        const x = rad * Math.cos(a),
          y = rad * 0.756 * Math.sin(a);
        const z = rad * (0.163 * Math.sin(a * 3 + id) + 0.36 * Math.cos(a));
        const gap = 0.319 + 0.557 * Math.sin(a * 4 + id + strand * 2.35) + 0.258 * Math.sin(a * 15);
        const fragment = 0.027 + 0.973 * ease(gap);
        this.knot(
          p.x + m[0] * x + m[4] * y + m[8] * z,
          p.y + m[1] * x + m[5] * y + m[9] * z,
          p.z + m[2] * x + m[6] * y + m[10] * z,
          (0.963 + 1.371 * f) * (strand ? 0.477 : 1),
          power * fragment * (strand ? 0.69 : 0.887),
          0.864 + 0.131 * Math.cos(3 * a)
        );
      }
    }
  }

  drawFrame() {
    this.mesh.visible = this.n > 0;
    this.geometry.setDrawRange(0, this.indices);
    for (const a of [this.position, this.direction, this.light, this.taper, this.triangles]) a.needsUpdate = true;
  }

  dispose() {
    this.geometry.dispose();
    this.mesh.material.dispose();
  }
}
