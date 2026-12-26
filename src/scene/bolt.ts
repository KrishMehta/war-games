import * as T from 'three';

import { clamp, ease, TAU, type Point } from '../sim/course';
import { random, V } from './kit';

const trunk = 0, branch = 1, channel = 2, glow = 3, spark = 4;
const capacity = 2304;

// Each instance is a camera-facing segment with a soft edge. Project the
// tangent first so even channels running almost at the camera have a core.
// The last coordinate of each endpoint is the fraction attached to the rider.
const vertex = /* glsl */ `
  attribute vec4 first, last, style;
  uniform float age, scale, pixel, reduced;
  uniform vec3 source;
  varying vec3 shape;
  varying vec3 energy;
  varying float kind;
  vec3 drift(vec3 p) {
    float shift = (1.-reduced)*smoothstep(0.,1.7,age)*min(1.,p.y*.066);
    return p+vec3(2.8+sin(p.y*.36),.28,.63*cos(p.x*.82+p.y*.21))*shift;
  }
  vec3 flight(vec3 velocity, float t) {
    return velocity*((1.-exp(-.48*t))/.48)-vec3(0.,6.27*t*t,0.);
  }
  void main() {
    float seed = style.w;
    kind = style.z;
    float width = style.x*scale;
    float strength = style.y*(1.-.77*reduced);
    vec3 a = first.xyz, b = last.xyz;
    float tail = 1.-smoothstep(.66,2.5,age);
    vec3 tint = vec3(1.);
    if (kind == 2.) {
      float d = length(source);
      a = a*min(1.65,d*.01) + source*first.w;
      b = b*min(1.65,d*.01) + source*last.w;
      strength *= smoothstep(2.,9.,d)*exp(-3.1*age)*(1.-smoothstep(.48,1.05,age));
      tint = vec3(.71,.61,1.08);
    } else if (kind == 4.) {
      float life = .49+seed*1.12;
      float t = max(0.,age-first.w);
      vec3 v = a*(1.-.52*reduced);
      a = b+flight(v,max(0.,t-.032-.027*seed));
      b = b+flight(v,t);
      strength *= smoothstep(0.,.052,t)*(1.-smoothstep(.09,life,t));
      tint = mix(vec3(1.,.89,.94),vec3(1.32,.35,.055),smoothstep(.02,.83,t));
    } else {
      a = drift(a);
      b = drift(b);
      if (kind == 0.) {
        float fade = exp(-2.25*age);
        width *= .41+.59*fade;
        strength *= tail*(.11+.89*fade);
      } else if (kind == 1.) {
        strength *= exp(-age*(2.35+seed*1.54))*tail;
        tint = vec3(.76,.85,1.21);
      } else {
        strength *= exp(-2.78*age)*tail;
      }
    }
    if (kind != 2.) { a *= scale; b *= scale; }
    vec3 start = (modelViewMatrix*vec4(a,1.)).xyz;
    vec3 end = (modelViewMatrix*vec4(b,1.)).xyz;
    if (strength<.0008 || min(start.z,end.z)>-.3) {
      gl_Position = vec4(2.,2.,0.,1.);
      return;
    }
    if (start.z>-.3) start = mix(start,end,(-.3-start.z)/(end.z-start.z));
    if (end.z>-.3) end = mix(end,start,(-.3-end.z)/(start.z-end.z));
    vec3 pos;
    if (kind == 3.) {
      pos = start + vec3(position.xy*width,0.);
      shape = vec3(position.xy,0.);
    } else {
      float depth = -.5*(start.z+end.z);
      vec2 span = (end.xy/(-end.z)-start.xy/(-start.z))*depth;
      float len = max(.0001,length(span));
      vec2 axis = span/len;
      float core = max(width,depth*pixel*.48);
      float u = position.x*.5+.5;
      pos = mix(start,end,u);
      vec2 edge = vec2(position.x*1.28,position.y*7.);
      pos.xy += (axis*edge.x+vec2(-axis.y,axis.x)*edge.y)*core;
      shape = vec3(u*len/core+edge.x,edge.y,len/core);
      strength *= min(1.,width/core)*smoothstep(.65,3.1,depth);
    }
    energy = tint*strength;
    gl_Position = projectionMatrix*vec4(pos,1.);
  }
`;

const fragment = /* glsl */ `
  varying vec3 shape;
  varying vec3 energy;
  varying float kind;
  void main() {
    vec3 radiance;
    if (kind == 3.) {
      float d = dot(shape.xy,shape.xy);
      radiance = vec3(.21,.48,1.22)*max(0.,exp(-5.6*d)-.004);
    } else {
      float end = max(0.,max(-shape.x,shape.x-shape.z));
      float d = length(vec2(end,shape.y));
      float core = 1.-smoothstep(.33,1.22,d);
      float rim = exp(-d*.95);
      radiance = vec3(3.72,4.44,5.08)*core + vec3(.51,1.23,3.24)*rim;
      radiance += vec3(.089,.224,.65)*max(0.,exp(-.104*d*d)-.006);
    }
    gl_FragColor = vec4(energy*radiance,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    // On the direct-to-screen path the blend happens after conversion to
    // sRGB. Limit the fringe so overlapping fog does not clip to white.
    #ifdef TONE_MAPPING
      gl_FragColor.a = kind == 3. ? .16 : .39+.48*smoothstep(.15,1.45,radiance.b*energy.b);
    #endif
  }
`;

// Subdivide in three dimensions. Each fork starts on an existing node of
// its parent so the silhouette remains connected during the afterglow.
function leader(a: T.Vector3, b: T.Vector3, depth: number, roughness: number, rand: () => number) {
  let path = [a, b];
  for (let i = 0; i < depth; i++) {
    const divided = [a];
    for (let j = 1; j < path.length; j++) {
      const head = path[j - 1], tail = path[j];
      const offset = V(rand() - 0.5, (rand() - 0.5) * 0.69, rand() - 0.5);
      divided.push(head.clone().lerp(tail, 0.38 + 0.24 * rand())
        .addScaledVector(offset, head.distanceTo(tail) * roughness), tail);
    }
    path = divided;
  }
  return path;
}

const attribute = () => new T.InstancedBufferAttribute(new Float32Array(capacity * 4), 4);

export class Lightning {
  readonly root = new T.Group();
  private readonly light = new T.PointLight(0xabcaff, 0, 92);
  private readonly first = attribute();
  private readonly last = attribute();
  private readonly style = attribute();
  private readonly geometry = new T.InstancedBufferGeometry();
  private readonly uniforms = {
    age: { value: 0 }, pixel: { value: 1 / 720 }, scale: { value: 1 },
    reduced: { value: 0 }, source: { value: V() }
  };
  private elapsed = -1;
  private count = 0;

  constructor(scene: T.Scene) {
    const { geometry } = this;
    geometry.setAttribute('position', new T.Float32BufferAttribute([
      -1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0
    ], 3));
    geometry.setIndex([0, 1, 2, 2, 1, 3]);
    geometry.setAttribute('first', this.first);
    geometry.setAttribute('last', this.last);
    geometry.setAttribute('style', this.style);
    geometry.instanceCount = 0;
    const mesh = new T.Mesh(geometry, new T.ShaderMaterial({
      uniforms: this.uniforms, vertexShader: vertex, fragmentShader: fragment,
      blending: T.AdditiveBlending, depthWrite: false, transparent: true
    }));
    const viewport = new T.Vector2();
    mesh.onBeforeRender = (renderer, _scene, camera) => {
      const h = renderer.getDrawingBufferSize(viewport).y;
      this.uniforms.pixel.value = 2 / (Math.max(1, h) * camera.projectionMatrix.elements[5]);
    };
    mesh.frustumCulled = false;
    mesh.renderOrder = 24;
    this.root.name = 'Lightning';
    this.root.add(mesh);
    this.root.visible = false;
    // Keep the number of lights stable. Switching a point light in and out
    // on impact would recompile the materials on every nearby mount.
    scene.add(this.root, this.light);
  }

  private stroke(a: T.Vector3, b: T.Vector3, radius: number, gain: number, kind: number,
    seed = 0, start = 0, stop = 0) {
    const i = this.count++;
    this.first.setXYZW(i, a.x, a.y, a.z, start);
    this.last.setXYZW(i, b.x, b.y, b.z, stop);
    this.style.setXYZW(i, radius, gain, kind, seed);
  }

  private strike(point: Point, large: boolean) {
    this.count = 0;
    const rand = random(Math.round(151 * point.x + 269 * point.z + 193 * point.y));
    const bolt = leader(V(), V(54, 318, -76), 8, 0.36, rand);
    for (let i = 1; i < bolt.length; i++) {
      const a = bolt[i - 1], b = bolt[i];
      this.stroke(a, b, 0.185 + rand() * 0.06, 0.94 + 0.16 * rand(), trunk);
      if (i % 6 === 1) this.stroke(a, a, 24 + rand() * 17, 0.073, glow);
    }
    const fork = (start: T.Vector3, angle: number, length: number, level: number) => {
      const dive = (rand() - 0.84) * 0.94;
      const end = start.clone().addScaledVector(V(Math.sin(angle), dive, Math.cos(angle)), length);
      end.y = Math.max(end.y, 2.1 + rand() * 5.4);
      const path = leader(start, end, level, 0.5, rand);
      const seed = rand();
      for (let i = 1; i < path.length; i++) {
        const fade = 1 - (i - 1) / (path.length - 1);
        this.stroke(path[i - 1], path[i], (level === 5 ? 0.091 : 0.055) * (0.27 + 0.73 * fade),
          fade * (level === 5 ? 0.64 : 0.42), branch, seed);
      }
      if (level === 5) {
        for (const n of [7, 16, 25]) fork(path[n], angle + (rand() - 0.5) * 2.7, length * (0.19 + 0.31 * rand()), 3);
      }
    };
    for (let i = 0; i < (large ? 22 : 14); i++) {
      const start = bolt[Math.floor(4 + (i + rand()) ** 1.59 * 1.61)];
      fork(start, i * 2.4 + rand(), Math.min(91, 6 + start.y * (0.37 + 0.79 * rand())), 5);
    }
    const arc = leader(V(), V(0, 100, 0), 6, 0.19, rand);
    arc.forEach((p, i) => {
      p.y -= i / 64 * 100;
      p.y += 6.4 * Math.sin(i / 64 * Math.PI);
      if (i) this.stroke(arc[i - 1], p, 0.076, 0.34, channel, 0, (i - 1) / 64, i / 64);
    });
    this.stroke(V(0, 1.1), V(), 26, large ? 0.48 : 1.26, glow);
    for (let i = 0; i < (large ? 103 : 59); i++) {
      const a = rand() * TAU, r = 7.4 + 26 * rand();
      const velocity = V(Math.sin(a) * r, rand() * 29 - 7, Math.cos(a) * r);
      this.stroke(velocity, V(0, 0.84), 0.045 + rand() * 0.098, 0.31 + rand(), spark, rand(), rand() * 0.22);
    }
    this.geometry.instanceCount = this.count;
    this.first.needsUpdate = this.last.needsUpdate = this.style.needsUpdate = true;
  }

  update(age: number, target: Point, camera: T.PerspectiveCamera, reduced: boolean, large: boolean, source?: Point) {
    const u = this.uniforms;
    this.root.visible = age >= 0 && age < 2.5;
    if (!this.root.visible) {
      this.light.intensity = 0;
      this.elapsed = -1;
      return;
    }
    const scale = large ? 1 : 0.47;
    if (this.elapsed < 0 || age < this.elapsed || scale !== u.scale.value) this.strike(target, large);
    this.elapsed = u.age.value = age;
    u.reduced.value = reduced ? 1 : 0;
    u.scale.value = scale;
    this.root.position.copy(target);
    const span = u.source.value.set(0, 0, 0);
    if (source) span.copy(source).sub(this.root.position);
    this.light.position.copy(this.root.position);
    const d = span.length();
    if (source && d > 14 && camera.position.distanceToSquared(source) < camera.position.distanceToSquared(target)) {
      this.light.position.addScaledVector(span, clamp(1 - 9 / d));
    }
    this.light.position.y += 5.7 * scale;
    this.light.intensity = (large ? 391 : 151) * (reduced ? 0.16 : 1) * Math.exp(-4.8 * age) * (1 - ease(age / 1.1));
  }
}
