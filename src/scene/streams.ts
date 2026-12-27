import * as T from 'three';

import type { Point } from '../sim/course';

// One bent sheet per breath. Widen the *projected* axis: a jet seen down
// its length needs a foreshortened end cap, not a line through the camera.
const vertex = /* glsl */ `
  attribute vec4 start;
  attribute vec4 end;
  varying vec2 st;
  varying vec4 front;
  varying vec3 gas;
  void main() {
    float age = start.w;
    float born = smoothstep(0.,.34,age);
    float gone = smoothstep(.56,1.,age);
    float f = mix(gone,born,uv.x);
    vec3 a = (viewMatrix*vec4(start.xyz,1.)).xyz;
    vec3 b = (viewMatrix*vec4(end.xyz,1.)).xyz;
    vec3 dir = b-a;
    float d = max(1.,length(dir));
    vec3 p = a+f*dir;
    vec2 delta = dir.xy+p.xy*dir.z/max(.1,-p.z);
    vec2 axis = length(delta)>.0001 ? normalize(delta) : vec2(1.,0.);
    vec2 normal = vec2(-axis.y,axis.x);
    float along = 1.-smoothstep(.04,.62,length(delta)/d);
    float cold = end.w;
    float width = (.58+min(d*.16,15.6)*pow(f,.87))*(1.-cold*.29);
    float lift = sin(f*3.14159)*.023*d;
    float twist = sin(f*17.3-15.1*age)+.53*cos(f*31.-age*28.9);
    p += mat3(viewMatrix)*vec3(0.,lift,0.);
    p.xy += normal*width*((uv.y-.5)*2.+twist*.072);
    p.xy += axis*width*along*(uv.x*2.-1.);
    st = vec2(f,uv.y*2.-1.);
    gas = vec3(cold,age,clamp(d*.012,.35,1.46));
    front = vec4(uv.x,born-gone,along,-p.z);
    gl_Position = projectionMatrix*vec4(p,1.);
  }
`;

const fragment = /* glsl */ `
  uniform float clock;
  uniform sampler2D flow;
  varying vec2 st;
  varying vec4 front;
  varying vec3 gas;
  void main() {
    float f = st.x, cold = gas.x, age = gas.y;
    // The centre races ahead. Slower layers at the boundary roll back
    // into the oncoming flame and split it into long, uneven tongues.
    float phase = age*2.19;
    vec2 uv = vec2((f-.14*st.y*st.y)*gas.z-phase,st.y*.29+.039*clock);
    vec3 a = texture2D(flow,uv*.73).rgb;
    vec3 b = texture2D(flow,uv*vec2(1.21,1.61)+.19*(a.bg-.5)+vec2(.37*age,.4)).rgb;
    vec3 c = texture2D(flow,uv*vec2(2.14,3.81)+.21*(b.rg-.5)).rgb;
    float grain = texture2D(flow,uv*vec2(5.1,6.44)+.123*c.rg).g;
    float curl = (a.b-.5)*.51+(b.r-.5)*.45+(c.b-.5)*.24;
    float r = abs(st.y+curl*(.42+.63*f));
    r += front.z*pow(abs(2.*front.x-1.),3.)*.6;
    float shear = (a.g-.48)*.77+(b.b-.53)*.79+(c.r-.5)*.62+(grain-.5)*.38;
    float nose = 1.-smoothstep(.7,1.,front.x);
    float end = (1.-nose)*(.44+.56*f);
    float heat = 1.19-r*1.52-f*.36-end*.54+shear*(.49+.71*f);
    float smoke = 1.-smoothstep(.06,.66,abs(heat+.11));
    float cover = smoothstep(0.,.05,front.x)*(1.-smoothstep(.93,.999,front.x));
    cover *= smoothstep(0.,.28,front.y)*(1.-smoothstep(.74,1.,abs(st.y)));
    cover *= smoothstep(.37,4.,front.w);
    float body = smoothstep(.01,.29,heat);
    float opacity = cover*(body+.4*smoke*(1.-body));
    vec3 edge = mix(vec3(.47,.041,.008),vec3(.028,.105,.46),cold);
    vec3 red = mix(vec3(2.08,.207,.009),vec3(.021,.485,2.47),cold);
    vec3 gold = mix(vec3(4.23,1.19,.064),vec3(.075,1.74,4.91),cold);
    vec3 white = mix(vec3(5.49,4.05,1.62),vec3(2.82,4.81,6.41),cold);
    vec3 colour = mix(edge,red,smoothstep(-.16,.39,heat));
    colour = mix(colour,gold,smoothstep(.31,.78,heat));
    colour = mix(colour,white,smoothstep(.77,1.19,heat));
    gl_FragColor = vec4(colour,opacity);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export class Streams {
  private geo = new T.InstancedBufferGeometry();
  private from = new T.InstancedBufferAttribute(new Float32Array(32), 4);
  private to = new T.InstancedBufferAttribute(new Float32Array(32), 4);
  private clock = { value: 0 };
  private surface: T.Mesh;

  constructor(scene: T.Scene, flow: T.Texture) {
    const strip = new T.PlaneGeometry(1, 1, 52, 1);
    this.geo.index = strip.index;
    this.geo.attributes.position = strip.attributes.position;
    this.geo.attributes.uv = strip.attributes.uv;
    this.geo.setAttribute('start', this.from);
    this.geo.setAttribute('end', this.to);
    const mat = new T.ShaderMaterial({
      uniforms: { flow: { value: flow }, clock: this.clock },
      vertexShader: vertex, fragmentShader: fragment, side: T.DoubleSide,
      transparent: true, depthWrite: false
    });
    mat.forceSinglePass = true;
    this.surface = new T.Mesh(this.geo, mat);
    this.surface.name = 'Fire breath';
    this.surface.frustumCulled = false;
    this.surface.renderOrder = 20;
    this.surface.visible = false;
    scene.add(this.surface);
  }

  begin(t: number) {
    this.clock.value = t;
    this.surface.visible = false;
    this.geo.instanceCount = 0;
  }

  put(a: Point, b: Point, age: number, cold: boolean) {
    if (age <= 0 || age >= 1 || this.geo.instanceCount >= this.from.count) return;
    const i = this.geo.instanceCount++;
    this.surface.visible = true;
    this.from.setXYZW(i, a.x, a.y, a.z, age);
    this.to.setXYZW(i, b.x, b.y, b.z, cold ? 1 : 0);
    this.from.needsUpdate = this.to.needsUpdate = true;
  }
}
