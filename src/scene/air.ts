import * as T from 'three';

import { ease, type Point } from '../sim/course';
import { random } from './kit';
import { landing } from './field';

// Camera-facing quads keep smoke, flying grit and flame edges soft without
// stretching a screen-space sprite as the player looks down the mountain.
const vertex = /*glsl*/ `
  attribute vec3 at;
  attribute vec4 state;
  attribute vec3 pigment;
  varying vec2 st;
  varying vec3 glass;
  varying float opacity;
  varying float id;
  varying float distanceToEye;
  void main(){
    st=uv;glass=pigment;opacity=state.z;id=state.w;
    vec4 p=modelViewMatrix*vec4(at,1.);
    distanceToEye=-p.z;
    p.xy+=position.xy*state.xy;
    gl_Position=projectionMatrix*p;
  }
`;
const common = /*glsl*/ `
  varying vec2 st;
  varying vec3 glass;
  varying float opacity;
  varying float id;
  varying float distanceToEye;
  uniform sampler2D flow;
  uniform float t;
`;
const finish = /*glsl*/ `
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;
const dust =
  common +
  /*glsl*/ `
  void main(){
    vec2 uv=st-.5;
    vec2 n=st*.34+vec2(id+t*.024,-t*.045-id);
    vec3 a=texture2D(flow,n).rgb;
    vec3 b=texture2D(flow,n*2.43+.124*a.gb).rgb;
    float billow=smoothstep(.19,.74,a.r*.61+b.r*.54+b.g*.19);
    float edge=(1.-smoothstep(.093,.5,length(uv+.093*(b.gb-.5))));
    float body=opacity*billow*edge*smoothstep(.17,1.41,distanceToEye);
    gl_FragColor=vec4(glass*(.7+.62*a.r),body);
` +
  finish;
const heat =
  common +
  /*glsl*/ `
  void main(){
    vec2 uv=st;
    float lifetime=t*(1.32+.29*fract(id*81.72));
    vec2 sampleAt=vec2(id+uv.x*.47,uv.y*.63-lifetime*.95);
    vec3 a=texture2D(flow,sampleAt*.75).rgb;
    vec3 b=texture2D(flow,vec2(1.42,.72)*sampleAt+.165*a.gb+vec2(id,lifetime*.256)).rgb;
    float h=st.y;
    float x=st.x-.5-h*(.094+.046*sin(2.56*t+id*58.9))+(a.r-.5)*(.21+.36*h);
    float heart=(.75*a.r+.54*b.r+.17*b.g);
    float d=abs(x)*1.96+h*1.21+.19*abs(b.r-.5);
    float f=heart*.49+.48-d;
    float cut=smoothstep(.0,.126,h);
    vec3 col=mix(vec3(3.11,.25,.009),vec3(6.1,2.22,.166),smoothstep(.11,.382,f));
    col=mix(col,vec3(9.,6.46,2.68),smoothstep(.43,.76,f));
    float alpha=smoothstep(.0,.24,f)*cut*opacity;
    gl_FragColor=vec4(col,alpha);
` +
  finish;
const mote =
  common +
  /*glsl*/ `
  void main(){
     float a=1.-smoothstep(.04,.49,distance(st,vec2(.5)));
     gl_FragColor=vec4(glass,a*a*opacity*smoothstep(.29,1.55,distanceToEye));
` +
  finish;

class Sprays {
  mesh: T.Mesh<T.InstancedBufferGeometry, T.ShaderMaterial>;
  centres: T.InstancedBufferAttribute;
  settings: T.InstancedBufferAttribute;
  colors: T.InstancedBufferAttribute;
  count = 0;

  constructor(group: T.Group, capacity: number, map: T.Texture, formula: string, order: number, additive = false) {
    const g = new T.InstancedBufferGeometry();
    const quad = new T.PlaneGeometry(1, 1);
    g.index = quad.index;
    g.attributes.position = quad.attributes.position;
    g.attributes.uv = quad.attributes.uv;
    const slot = (name: string, n: number) => {
      const a = new T.InstancedBufferAttribute(new Float32Array(n * capacity), n).setUsage(T.DynamicDrawUsage);
      g.setAttribute(name, a);
      return a;
    };
    this.centres = slot('at', 3);
    this.settings = slot('state', 4);
    this.colors = slot('pigment', 3);
    g.instanceCount = 0;
    const material = new T.ShaderMaterial({
      vertexShader: vertex,
      fragmentShader: formula,
      transparent: true,
      depthWrite: false,
      uniforms: { t: { value: 0 }, flow: { value: map } },
      blending: additive ? T.AdditiveBlending : T.NormalBlending
    });
    this.mesh = new T.Mesh(g, material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = order;
    group.add(this.mesh);
  }

  put(x: number, y: number, z: number, w: number, h: number, a: number, seed: number, r: number, g: number, b: number) {
    if (a < 0.001 || this.count >= this.centres.count) return;
    this.centres.setXYZ(this.count, x, y, z);
    this.settings.setXYZW(this.count, w, h, a, seed);
    this.colors.setXYZ(this.count++, r, g, b);
  }

  draw(t: number) {
    this.mesh.geometry.instanceCount = this.count;
    this.mesh.visible = this.count > 0;
    this.mesh.material.uniforms.t.value = t;
    this.centres.needsUpdate = this.settings.needsUpdate = this.colors.needsUpdate = true;
    this.count = 0;
  }
}

const frac = (n: number) => n - Math.floor(n);

export class Air {
  readonly group = new T.Group();
  readonly motes: Sprays;
  readonly plume: Sprays;
  readonly flame: Sprays;
  private readonly fire = new T.PointLight(0xff8635, 0, 5.4, 1.86);
  private readonly random = random(345);
  private readonly grit = Array.from({ length: 190 }, () => [this.random(), this.random(), this.random(), this.random()]);

  constructor(scene: T.Scene, flow: T.Texture, private sources: Point[]) {
    this.motes = new Sprays(this.group, 1200, flow, mote, 22, true);
    this.plume = new Sprays(this.group, 520, flow, dust, 18);
    this.flame = new Sprays(this.group, 170, flow, heat, 19);
    this.group.add(this.fire);
    scene.add(this.group);
  }

  draw(t: number, cam: T.Camera, quality: number, downstroke: number, frontier: boolean) {
    if (!frontier) this.braziers(cam, t, quality);
    else this.fire.intensity = 0;
    if (downstroke > 0 && downstroke < 4) this.wash(landing, downstroke);
    this.flame.draw(t);
    this.motes.draw(t);
    this.plume.draw(t);
  }

  wash(p: Point, elapsed: number) {
    for (const [a, b, c, d] of this.grit) {
      const t = elapsed - 0.48 * a;
      if (t < 0 || t > 2.8) continue;
      const r = (1 + 2.1 * c) + (3.9 + 5 * d) * Math.log(1 + t * 2);
      const x = p.x + r * Math.cos(6.28 * b) + t;
      const z = p.z + r * Math.sin(6.28 * b);
      const size = 1.25 + t * (1.68 + 1.6 * c);
      this.plume.put(x, p.y + 0.15 + t * d * 1.36, z, size * 1.6, size,
        0.39 * (1 - ease(t / 2.8)) * ease(t * 10), b, 0.48, 0.35, 0.23);
      if (t < 0.8) this.motes.put(x, p.y + 6 * t * (0.8 - t) * a, z, 0.05, 0.035, 1 - t, a, 0.8, 0.5, 0.23);
    }
  }
  private braziers(cam: T.Camera, t: number, q: number) {
    let dist = 100;
    for (const p of this.sources) {
      const { x, y, z } = p;
      const dd = cam.position.distanceToSquared(p);
      if (dd > 5900 || dd < 0.72) continue;
      const num = 0.49 * x + 0.912 * z;
      const amp = 0.87 + 0.11 * Math.sin(t * 11.74 + num) + 0.046 * Math.sin(t * 36 + num * 67);
      const sz = (y > 50 ? 1.13 : 0.873) * amp;
      this.flame.put(x, y + 0.421 * sz, z, sz * 1.09, sz, 1, num, 1, 1, 1);
      this.motes.put(x, y + 0.242 * sz, z, sz * 2.33, sz * 2.04, 0.386, num, 2.47, 0.619, 0.132);
      this.plume.put(x + 0.17, y + 0.987 * sz, z, sz * 1.13, sz * 1.72, 0.18, num, 0.32, 0.28, 0.27);
      if (dd < dist) {
        dist = dd;
        this.fire.position.set(x, y + 0.288, z);
        this.fire.intensity = amp * (q === 0 ? 0 : 11.9) * ease((100 - dd) / 46);
      }
      if (dd > 625 || q === 0) continue;
      for (let j = 0; j < 14; j++) {
        const seed = j * 421.352 + num;
        const dt = frac(t * (0.423 + 0.37 * frac(seed * 0.032)) + seed);
        const w = 0.015 + 0.021 * frac(seed * 12.25);
        this.motes.put(
          x + 0.135 * Math.sin(seed + t * 3.46) + dt * dt * 0.41,
          y + 0.27 + dt * 1.56,
          z + 0.148 * Math.cos(seed),
          w,
          w * (1.3 + 0.21 * Math.sin(seed)),
          (1 - dt) ** 1.3,
          seed,
          5,
          1.28,
          0.172
        );
      }
    }
    if (dist === 100) this.fire.intensity = 0;
  }
}
