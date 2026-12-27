import * as T from 'three';

import { lastCharge, type Battle } from '../sim/battle';
import { clamp, ease, TAU } from '../sim/course';
import type { Rescue } from '../sim/rescue';
import { random } from './kit';

// Suspended droplets catch two tiny reflections of the sky. The larger,
// nearer ones fall out of focus. No wall-clock animation during a hold.
export class Stillness {
  readonly air: T.Points<T.BufferGeometry, T.ShaderMaterial>;

  constructor(scene: T.Scene) {
    const geometry = new T.BufferGeometry();
    const seeds = [], drops = [];
    const rand = random(9165);
    for (let i = 0; i < 700; i++) {
      const r = 2.2 + 34 * rand() ** 0.8;
      const y = 2 * rand() - 1, a = rand()*TAU;
      const flat = r*Math.sqrt(1-y*y);
      seeds.push(flat*Math.cos(a), y*r, flat*Math.sin(a));
      drops.push(0.5 + rand() ** 2, rand(), rand());
    }
    geometry.setAttribute('position', new T.Float32BufferAttribute(seeds, 3));
    geometry.setAttribute('drop', new T.Float32BufferAttribute(drops, 3));
    const material = new T.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { size: { value: 1 }, intensity: { value: 1 } },
      vertexShader: /* glsl */ `
        attribute vec3 drop;
        uniform float size;
        varying vec4 light;
        void main(){
          vec4 p=modelViewMatrix*vec4(position,1.);
          float z=max(.1,-p.z);
          float lens=1.-smoothstep(1.6,8.,z);
          float alpha=(.45+.55*drop.y)*smoothstep(.54,3.,z)*(1.-smoothstep(32.,64.,z));
          light=vec4(alpha,drop.z,lens,drop.x);
          gl_Position=projectionMatrix*p;
          gl_PointSize=clamp(size*drop.x*(1.+.84*lens)/z,2.,48.);
        }`,
      fragmentShader: /* glsl */ `
        uniform float intensity;
        varying vec4 light;
        void main(){
          vec2 p=gl_PointCoord*2.-1.;
          float r=length(p);
          if(r>=1.)discard;
          float core=exp(-18.*r*r);
          float glint=exp(-106.*pow(length(p-vec2(-.11,.15)),2.));
          float halo=exp(-3.92*r*r);
          float ring=1.-smoothstep(.0,.132,abs(r-.41));
          float focus=mix(.76*core+.38*halo+.27*ring,halo*.56,light.z);
          vec3 tint=mix(vec3(.41,.91,1.46),vec3(2.3,1.28,.19),smoothstep(.1,.42,light.y));
          vec3 color=tint*(.8+core*.42)+vec3(2.,1.9,1.51)*(glint+.21*ring);
          gl_FragColor=vec4(color,intensity*light.x*focus);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`
    });
    this.air = new T.Points(geometry, material);
    this.air.name = 'Held in the light';
    this.air.renderOrder = 11;
    this.air.visible = false;
    scene.add(this.air);
  }

  update(rescue: Rescue | undefined, battle: Battle | undefined, pixels: number, reduced: boolean) {
    const event = rescue?.stopped ? rescue : battle?.stopped ? battle : undefined;
    this.air.visible = !!event;
    if (!event) return -1;
    const elapsed = rescue?.stopped ? rescue.age : lastCharge - battle!.frozen;
    const wave = reduced ? 1 : clamp(elapsed / 0.57);
    this.air.position.copy(event.target);
    const u = this.air.material.uniforms;
    u.size.value = pixels * 0.246;
    u.intensity.value = ease(wave*3) * (battle ? 0.46 : 0.92);
    return wave;
  }
}
