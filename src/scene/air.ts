import * as T from 'three';

import { ease, type Point } from '../sim/course';
import { Ribbons } from './ribbons';
import { random } from './kit';
import { landing } from './field';

// Camera-facing quads keep smoke, flying grit and flame edges soft without
// stretching a screen-space sprite as the player looks down the mountain.
const vertex = /*glsl*/ `
  attribute vec3 at;
  attribute vec4 state;
  attribute vec3 pigment;
  #ifdef STREAKS
    attribute vec3 streak;
    varying float flying;
  #endif
  varying vec2 st;
  varying vec3 glass;
  varying float opacity;
  varying float id;
  varying float distanceToEye;
  void main(){
    st=uv;glass=pigment;opacity=state.z;id=state.w;
    vec4 p=modelViewMatrix*vec4(at,1.);
    distanceToEye=-p.z;
    #ifdef STREAKS
      // Project the velocity so a spark follows its trajectory at every
      // bank angle, including when viewed along the jet.
      vec3 v = mat3(modelViewMatrix)*streak;
      vec2 trail = v.xy+p.xy*v.z/max(.1,-p.z);
      flying = step(.0001,length(trail));
      if (flying>.5) {
        vec2 axis = normalize(trail);
        p.xy += vec2(axis.y,-axis.x)*position.x*state.x +
          axis*position.y*(state.y+length(trail));
      } else p.xy+=position.xy*state.xy;
    #else
      p.xy+=position.xy*state.xy;
    #endif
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
    vec2 n=st*.41+vec2(id+t*.029,-t*.074-id);
    vec3 a=texture2D(flow,n).rgb;
    vec3 b=texture2D(flow,n*1.91+.24*a.gb).rgb;
    float wisps=texture2D(flow,n*4.63+.183*b.rg).r;
    float billow=.52*a.r+.31*b.r+.17*wisps;
    float r=length(uv+.135*(b.gb-.5)+.086*(a.gb-.5));
    float body=smoothstep(.18,.64,billow+.27-r*1.21);
    body*=opacity*(1.-smoothstep(.32,.5,length(uv)))*smoothstep(.32,2.2,distanceToEye);
    float scatter=.42+.29*st.y+.66*billow+.37*(a.b-b.g);
    gl_FragColor=vec4(glass*scatter,body);
` +
  finish;
const heat =
  common +
  /*glsl*/ `
  void main(){
    float h=st.y;
    float phase=t*(.69+.29*fract(id*81.72));
    float crosswind=(mat3(viewMatrix)*vec3(1.,0.,-.28)).x;
    float gust=.18+.084*sin(2.26*t+id*58.9);
    float x=st.x-.5-h*h*crosswind*gust;
    vec2 uv=vec2(x*.68+id,h*.39-phase*.54);
    vec3 a=texture2D(flow,uv).rgb;
    vec3 b=texture2D(flow,uv*vec2(1.74,1.31)+.181*(a.gb-.5)+vec2(0.,phase*.16)).rgb;
    vec3 c=texture2D(flow,uv*vec2(3.72,2.1)+.179*(b.rg-.5)).rgb;
    float curl=(a.b-.5)*.45+(b.g-.5)*.26+(c.r-.5)*.21;
    float core=abs(x+curl*(.39+h));
    float eddy=.63*(a.r-.5)+.58*(b.r-.5)+.42*(c.g-.5);
    float f=1.08-.94*h-1.88*core+eddy*(.48+.81*h);
    float edge=(1.-smoothstep(.391,.5,abs(st.x-.5)))*(1.-smoothstep(.71,.996,h));
    float alpha=opacity*edge*smoothstep(0.,.114,h)*smoothstep(.13,.34,f);
    vec3 col=mix(vec3(1.41,.07,.004),vec3(4.37,.69,.031),smoothstep(.18,.51,f));
    col=mix(col,vec3(6.23,2.72,.28),smoothstep(.43,.77,f));
    col=mix(col,vec3(7.8,5.37,2.22),smoothstep(.67,.98,f));
    gl_FragColor=vec4(col,alpha*smoothstep(.35,1.2,distanceToEye));
` +
  finish;
const mote =
  common +
  /*glsl*/ `
  varying float flying;
  void main(){
     float a=1.-smoothstep(.04,.49,distance(st,vec2(.5)));
     if(flying>.5){
       float trail=1.-smoothstep(.77,1.,st.y);
       a=(1.-smoothstep(.04,.49,abs(st.x-.5)))*sqrt(clamp(st.y,0.,1.))*trail;
     }
     gl_FragColor=vec4(glass,a*a*opacity*smoothstep(.29,1.55,distanceToEye));
` +
  finish;

// Chips tumble in three dimensions. They share a small batch with the
// cinders thrown from the rooftops and stone kicked up by the first beat.
const tumble = /* glsl */ `
  attribute vec3 at;
  attribute vec4 state;
  attribute vec3 pigment;
  uniform float t;
  varying vec4 tint;
  mat2 spin(float a) { return mat2(cos(a),sin(a),-sin(a),cos(a)); }
  void main(){
    float seed=state.w;
    mat2 turn=spin(seed*37.13+t*(4.31+11.47*fract(seed*7.7)));
    mat2 roll=spin(seed*17.71+t*(2.37+8.89*fract(seed*2.1)));
    vec3 p=position*vec3(state.x,state.y,state.x*.71);
    vec3 n=normal;
    p.xy=roll*p.xy;
    p.yz=turn*p.yz;
    n.xy=roll*n.xy;
    n.yz=turn*n.yz;
    vec4 eye=modelViewMatrix*vec4(at+p,1.);
    float scatter=.39+.67*max(0.,dot(n,vec3(.74,.44,-.51)))+.24*n.y;
    tint=vec4(pigment*scatter,state.z*smoothstep(.7,3.,-eye.z));
    gl_Position=projectionMatrix*eye;
  }
`;
const chip = /* glsl */ `
  varying vec4 tint;
  void main(){
    gl_FragColor=tint;
` + finish;

class Sprays {
  mesh: T.Mesh<T.InstancedBufferGeometry, T.ShaderMaterial>;
  centres: T.InstancedBufferAttribute;
  settings: T.InstancedBufferAttribute;
  colors: T.InstancedBufferAttribute;
  streak?: T.InstancedBufferAttribute;
  count = 0;

  constructor(group: T.Group, capacity: number, map: T.Texture, formula: string, order: number, additive = false) {
    const g = new T.InstancedBufferGeometry();
    const shape = formula === chip ? new T.TetrahedronGeometry(0.59) : new T.PlaneGeometry(1, 1);
    g.index = shape.index;
    g.attributes.position = shape.attributes.position;
    if (formula === chip) g.attributes.normal = shape.attributes.normal;
    else g.attributes.uv = shape.attributes.uv;
    const slot = (name: string, n: number) => {
      const a = new T.InstancedBufferAttribute(new Float32Array(n * capacity), n).setUsage(T.DynamicDrawUsage);
      g.setAttribute(name, a);
      return a;
    };
    this.centres = slot('at', 3);
    this.settings = slot('state', 4);
    this.colors = slot('pigment', 3);
    if (additive) this.streak = slot('streak', 3);
    g.instanceCount = 0;
    const material = new T.ShaderMaterial({
      defines: additive ? { STREAKS: 1 } : {},
      vertexShader: formula === chip ? tumble : vertex,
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

  put(x: number, y: number, z: number, w: number, h: number, a: number, seed: number, r: number, g: number, b: number,
    dx = 0, dy = 0, dz = 0) {
    if (a < 0.001 || this.count >= this.centres.count) return;
    this.centres.setXYZ(this.count, x, y, z);
    this.settings.setXYZW(this.count, w, h, a, seed);
    this.streak?.setXYZ(this.count, dx, dy, dz);
    this.colors.setXYZ(this.count++, r, g, b);
  }

  draw(t: number) {
    this.mesh.geometry.instanceCount = this.count;
    this.mesh.visible = this.count > 0;
    this.mesh.material.uniforms.t.value = t;
    if (this.count) {
      this.centres.needsUpdate = this.settings.needsUpdate = this.colors.needsUpdate = true;
      if (this.streak) this.streak.needsUpdate = true;
    }
    this.count = 0;
  }
}

const frac = (n: number) => n - Math.floor(n);

export class Air {
  readonly group = new T.Group();
  readonly motes: Sprays;
  readonly ribbons: Ribbons;
  readonly plume: Sprays;
  readonly flame: Sprays;
  readonly chips: Sprays;
  private readonly fire = new T.PointLight(0xff8635, 0, 5.4, 1.86);
  private breath = 0;
  private readonly random = random(345);
  private readonly grit = Array.from({ length: 190 }, () => [this.random(), this.random(), this.random(), this.random()]);

  constructor(scene: T.Scene, flow: T.Texture, private sources: Point[]) {
    this.ribbons = new Ribbons(this.group, flow);
    this.motes = new Sprays(this.group, 1200, flow, mote, 22, true);
    this.plume = new Sprays(this.group, 520, flow, dust, 18);
    this.flame = new Sprays(this.group, 170, flow, heat, 19);
    this.chips = new Sprays(this.group, 520, flow, chip, 17);
    this.group.add(this.fire);
    scene.add(this.group);
  }

  draw(t: number, cam: T.Camera, quality: number, downstroke: number, frontier: boolean) {
    if (!frontier) {
      this.fire.color.setHex(0xff8635);
      this.fire.distance = 5.4;
      this.braziers(cam, t, quality);
    } else {
      this.fire.intensity = this.breath;
    }
    this.breath = 0;
    if (downstroke > 0 && downstroke < 4) this.wash(landing, downstroke);
    if (quality === 0) this.chips.count = 0;
    this.chips.draw(t);
    this.flame.draw(t);
    this.motes.draw(t);
    this.ribbons.draw(t);
    this.plume.draw(t);
  }

  // Share the brazier light at the frontier. The light count stays fixed,
  // so dragon and rider materials need no recompilation on the first breath.
  lightBreath(origin: Point, heading: T.Vector3, age: number, reduced: boolean) {
    const energy = ease(age / 0.11) * (1 - ease((age - 0.48) / 0.29));
    this.fire.color.setHex(0xff8135);
    this.fire.distance = 29;
    this.fire.position.copy(origin).addScaledVector(heading, 2.21);
    this.breath = energy * (reduced ? 75 : 223 + 27 * Math.sin(age * 28.7));
  }

  wash(p: Point, elapsed: number) {
    for (const [a, b, c, d] of this.grit) {
      const t = elapsed - 0.48 * a;
      if (t < 0 || t > 2.8) continue;
      const side = Math.cos(6.28 * b), depth = Math.sin(6.28 * b);
      const gust = 0.41 + 0.53 * side * side + 0.14 * Math.sin(39.3 * b);
      const r = (1 + 3.4 * c) + (4.6 + 6 * d) * Math.log(1 + t * 2) * gust;
      const x = p.x + r * side + t * (1.6 + a);
      const z = p.z + r * depth - t * d;
      const size = 1.12 + t * (1.31 + 2.38 * c);
      const tint = 0.69 + 0.49 * a;
      this.plume.put(x, p.y + 0.15 + t * d * 1.63, z, size * 1.72, size,
        0.49 * gust * (1 - ease(t / 2.8)) * ease(t * 10), b, tint * 0.44, tint * 0.32, tint * 0.22);
      const lift = 6.7 * t * (0.53 + 0.38 * d - t);
      if (lift > 0) {
        const width = 0.036 + 0.094 * c;
        this.chips.put(x, p.y + 0.05 + lift * a, z, width, 1.4 * width, ease(lift * 3), a, 0.27, 0.21, 0.156);
        this.motes.put(x, p.y + lift * c, z, 0.047, 0.062, 1 - t, a, 0.79, 0.63, 0.41, side * 0.16, 0.032, depth * 0.16);
      }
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
      this.flame.put(x, y + 0.556 * sz, z, sz * 1.13, sz * 1.41, 1, num, 1, 1, 1);
      if (dd < 716) {
        this.flame.put(x + 0.113, y + 0.479 * sz, z - 0.103, sz * 0.86, sz * 1.17, 0.78, num + 0.42, 1, 1, 1);
      }
      this.motes.put(x, y + 0.242 * sz, z, sz * 2.33, sz * 2.04, 0.182, num, 2.47, 0.619, 0.132);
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
          0.172,
          0.067 * dt, 0.077, -0.024
        );
      }
    }
    if (dist === 100) this.fire.intensity = 0;
  }
}
