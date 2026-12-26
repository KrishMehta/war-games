import * as T from 'three';

import type { Point } from '../sim/course';

// One perspective strip per breath. The turbulent edge travels down its
// length, so a sideways view still reads as a jet from a moving mouth.
const vertex = /* glsl */ `
  attribute vec4 start;
  attribute vec4 end;
  varying vec2 st;
  varying float cold;
  varying float opacity;
  varying float size;
  void main() {
    float age=start.w;
    float born=smoothstep(0.,.34,age);
    float gone=smoothstep(.56,1.,age);
    float f=mix(gone,born,uv.x);
    cold=end.w;
    vec3 a=(viewMatrix*vec4(start.xyz,1.)).xyz;
    vec3 b=(viewMatrix*vec4(end.xyz,1.)).xyz;
    vec3 to=b-a;
    float d=max(1.,length(to));
    size=d;
    vec3 tangent=normalize(vec3(-to.y,to.x,.0001));
    vec3 p=mix(a,b,f);
    p.y+=sin(f*3.14159)*.021*d;
    p+=tangent*(uv.y-.5)*(.86+min(d*.22,17.)*pow(f,.83));
    st=vec2(f,uv.y*2.-1.);
    opacity=clamp((born-gone)*4.,0.,1.)*(1.-smoothstep(.89,1.,f))*
      smoothstep(0.,.115,1.-uv.x)*smoothstep(-.013,.05,uv.x);
    gl_Position=projectionMatrix*vec4(p,1.);
  }
`;
const fragment = /* glsl */ `
  uniform float clock;
  uniform sampler2D flow;
  varying float cold;
  varying float opacity;
  varying float size;
  varying vec2 st;
  void main() {
    vec2 uv=vec2(st.x*min(1.65,size*.025)-clock*1.75,.135*st.y+clock*.032);
    vec3 a=texture2D(flow,uv).rgb;
    vec3 b=texture2D(flow,uv*2.5+vec2(-.74*clock,.2)+a.gb*.18).rgb;
    float n=texture2D(flow,b.rg*.06+uv*7.2).r;
    float r=abs(st.y+.51*(a.r-.5)+.33*(b.r-.5));
    float d=clamp(1.19-r*1.71+(a.r-.5)*.71+(b.g-.5)*.67+.39*(n-.5)-st.x*.43,0.,1.);
    float alpha=opacity*smoothstep(.02,.49,d);
    vec3 edge=mix(vec3(.67,.059,.008),vec3(.026,.11,.53),cold);
    vec3 heart=mix(vec3(4.36,1.27,.064),vec3(.069,1.05,3.48),cold);
    vec3 col=mix(edge,heart,smoothstep(.12,.74,d));
    col=mix(col,vec3(5.1,3.87,2.36),.92*smoothstep(.68,1.,d));
    gl_FragColor=vec4(col,alpha);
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
    const strip = new T.PlaneGeometry(1, 1, 34, 1);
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
    const i = this.geo.instanceCount++;
    this.surface.visible = true;
    this.from.setXYZW(i, a.x, a.y, a.z, age);
    this.to.setXYZW(i, b.x, b.y, b.z, cold ? 1 : 0);
    this.from.needsUpdate = this.to.needsUpdate = true;
  }
}
