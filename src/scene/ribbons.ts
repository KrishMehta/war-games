import * as T from 'three';

import type { Point } from '../sim/course';

// All of a flight's curved effects share one mesh. Each pair of vertices
// is extruded in the image plane, normal to the projected trajectory.
const vertex = /* glsl */ `
  attribute vec3 along, tint;
  attribute vec4 state;
  varying vec4 ink;
  varying vec2 st;
  void main(){
    vec3 p=(viewMatrix*vec4(position,1.)).xyz;
    vec3 v=mat3(viewMatrix)*along;
    vec2 projected=v.xy+p.xy*v.z/max(.1,-p.z);
    vec2 axis=projected/max(length(projected),.0001);
    float shape=sin(3.14159265*state.x);
    p.xy+=vec2(-axis.y,axis.x)*state.y*state.z*(.34+.73*shape);
    st=state.xy;
    ink=vec4(tint,state.w*shape*smoothstep(.91,4.,-p.z));
    gl_Position=projectionMatrix*vec4(p,1.);
  }`;

const fragment = /* glsl */ `
  varying vec4 ink;
  varying vec2 st;
  uniform float clock;
  uniform sampler2D flow;
  void main(){
    float phase=st.x*.8-clock*.31;
    vec2 uv=vec2(phase,st.y*.037+clock*.022);
    vec3 n=texture2D(flow,uv).rgb;
    vec3 detail=texture2D(flow,3.7*uv+.12*n.gb).rgb;
    float swirl=(.5-n.g)*.42+(.5-detail.r)*.09;
    float x=st.y+swirl;
    float line=exp(-66.*x*x);
    float fringe=exp(-58.*pow(abs(x-.23-.17*n.r),2.));
    float veil=exp(-4.*x*x);
    float falloff=1.-smoothstep(.75,.99,abs(st.y));
    float alpha=falloff*abs(ink.a)*(.32+.88*detail.r);
    vec3 light=ink.rgb*(.79+.42*line);
    if (ink.a<0.){
      light=mix(vec3(.003,.002,.012),ink.rgb,.11*fringe);
      alpha*=.87*veil+.39*line;
    } else {
      alpha*=.77*line+.21*veil+.24*fringe;
    }
    gl_FragColor=vec4(light,clamp(alpha,0.,1.));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

const capacity = 1024;
export class Ribbons {
  readonly mesh: T.Mesh<T.BufferGeometry, T.ShaderMaterial>;
  private vertices = 0;
  private indices = 0;

  constructor(group: T.Group, flow: T.Texture) {
    const g = new T.BufferGeometry();
    for (const key of ['position', 'along', 'state', 'tint']) {
      const count = key === 'state' ? 4 : 3;
      g.setAttribute(key, new T.BufferAttribute(new Float32Array(count*capacity*2), count).setUsage(T.DynamicDrawUsage));
    }
    g.setIndex(new T.BufferAttribute(new Uint16Array(capacity*6), 1).setUsage(T.DynamicDrawUsage));
    this.mesh = new T.Mesh(g, new T.ShaderMaterial({
      uniforms: { clock: { value: 0 }, flow: { value: flow } },
      vertexShader: vertex, fragmentShader: fragment,
      transparent: true, depthWrite: false, side: T.DoubleSide, forceSinglePass: true
    }));
    this.mesh.name = 'Air currents and signets';
    this.mesh.visible = false;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 20;
    group.add(this.mesh);
  }

  trace(color: [number, number, number], width: number, gain: number, point: (s: number) => Point, steps = 42) {
    if (Math.abs(gain) < .003 || this.vertices + (steps+1)*2 > capacity*2) return;
    const { position, along, state, tint } = this.mesh.geometry.attributes;
    const index = this.mesh.geometry.index!;
    let p = point(0), before = p;
    for (let i = 0; i <= steps; i++) {
      const k = this.vertices;
      const after = i < steps ? point((i+1)/steps) : p;
      for (const side of [-1,1]) {
        const j = this.vertices++;
        position.setXYZ(j, p.x, p.y, p.z);
        along.setXYZ(j, after.x-before.x, after.y-before.y, after.z-before.z);
        state.setXYZW(j, i/steps, side, width, gain);
        tint.setXYZ(j, ...color);
      }
      if (i) {
        index.setXYZ(this.indices, k-2, k-1, k);
        index.setXYZ(this.indices+3, k-1, k+1, k);
        this.indices += 6;
      }
      before = p;
      p = after;
    }
  }

  draw(t: number) {
    this.mesh.visible = this.indices > 0;
    if (!this.indices) return;
    const g = this.mesh.geometry;
    g.setDrawRange(0, this.indices);
    g.index!.needsUpdate = true;
    for (const attr of Object.values(g.attributes)) attr.needsUpdate = true;
    this.mesh.material.uniforms.clock.value = t;
    this.indices = this.vertices = 0;
  }
}
