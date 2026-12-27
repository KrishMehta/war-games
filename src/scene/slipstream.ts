import * as T from 'three';

import type { Beast } from '../drake/anatomy';
import { clamp, ease } from '../sim/course';
import type { Flight } from '../sim/flight';

const life = 0.51;
const count = 48;

// The leading finger is skin-weighted entirely to its last joint at the
// tip. Sample that point in the same bind pose as the membrane.
function leadingEdge(beast: Beast, side: number) {
  const finger = beast.wings[side].digits[0];
  const offset = finger.at(1).applyMatrix4(beast.skeleton.boneInverses[finger.joint]);
  return { offset, bone: beast.bones[finger.joint] };
}

const vertexShader = /* glsl */ `
  attribute vec3 direction;
  attribute vec4 density;
  uniform float night;
  varying vec3 vapor;
  varying vec4 crossSection;
  void main() {
    vec3 p=(viewMatrix*vec4(position,1.)).xyz;
    vec3 t=mat3(viewMatrix)*direction;
    vec2 d=t.xy+p.xy*t.z/max(.05,-p.z);
    vec2 normal=length(d)>.0001 ? normalize(vec2(-d.y,d.x)) : vec2(1.,0.);
    float age=density.x;
    float radius=.085 + 1.13*pow(age,1.45);
    p.xy+=normal*density.y*radius;
    float flight=smoothstep(1.,8.,-p.z);
    float amount=.465*flight*density.z*(1.-smoothstep(.04,.79,age));
    vapor=vec3(.79,.88,1.)*mix(1.,.31,night);
    crossSection=vec4(density.y,amount,age,density.w);
    gl_Position=projectionMatrix*vec4(p,1.);
  }`;
const fragmentShader = /* glsl */ `
  varying vec3 vapor;
  varying vec4 crossSection;
  void main() {
    float age=crossSection.z, phase=crossSection.w;
    float x=crossSection.x;
    float eddy=sin(phase+2.1*x)+.56*cos(2.39*phase-4.*x)+.31*sin(3.87*phase+6.2*x);
    x+=age*(.23*eddy-.12*cos(phase*.39));
    float opacity=crossSection.y*(.72+.28*smoothstep(-.91,.95,eddy))*
      (.47*exp(-11.*x*x)+.53*exp(-4.6*x*x))*(1.-smoothstep(.62,.99,abs(crossSection.x)));
    gl_FragColor=vec4(vapor,opacity);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

// Two strips share a draw call. Samples stay in the air, independent of
// subsequent banking and camera motion. At 30 and 60 Hz the wake has the
// same lifetime. Coalesce faster frames so history remains bounded.
export class Slipstream {
  readonly mesh: T.Mesh<T.BufferGeometry, T.ShaderMaterial>;
  private beast?: Beast;
  private tips: ReturnType<typeof leadingEdge>[] = [];
  private positions = Array.from({ length: 2 }, () =>
    Array.from({ length: count }, () => new T.Vector3()));
  private times = new Float64Array(count);
  private loads = new Float32Array(count);
  private samples = 0;
  private last = -Infinity;
  private previous = new T.Vector3();
  private vector = new T.Vector3();

  constructor(scene: T.Scene) {
    const geometry = new T.BufferGeometry();
    for (const key of ['position', 'direction', 'density']) {
      const components = key === 'density' ? 4 : 3;
      const attribute = new T.BufferAttribute(new Float32Array(count * 4 * components), components);
      geometry.setAttribute(key, attribute.setUsage(T.DynamicDrawUsage));
    }
    const faces: number[] = [];
    for (let i = 0; i < count - 1; i++) {
      for (const k of [i * 2, (i + count) * 2]) {
        faces.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
      }
    }
    geometry.setIndex(faces);
    const material = new T.ShaderMaterial({
      vertexShader, fragmentShader, uniforms: { night: { value: 0 } },
      transparent: true, depthWrite: false, side: T.DoubleSide, forceSinglePass: true
    });
    this.mesh = new T.Mesh(geometry, material);
    this.mesh.name = 'Wingtip condensation';
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  update(beast: Beast, f: Flight, time: number, night: number, enabled: boolean) {
    if (!enabled || f.grounded || time < this.last || time - this.last > 0.18 ||
        this.beast !== beast || this.previous.distanceToSquared(f) > 14 ** 2) {
      this.mesh.visible = false;
      this.samples = 0;
      this.last = -Infinity;
      if (!enabled || f.grounded) return;
    }
    if (time === this.last) return;
    const fast = ease((f.speed - 31) / 18);
    const turn = ease((Math.abs(f.roll) - 0.48) / 0.57) * ease((f.speed - 16) / 12);
    const load = clamp(0.74*fast + 0.58*turn + 0.73*ease(f.surge / 0.86));
    while (this.samples && time - this.times[this.samples - 1] > life) this.samples--;
    if (load < 0.003 && !this.samples) return;
    if (this.beast !== beast) {
      this.beast = beast;
      this.tips = [leadingEdge(beast, 0), leadingEdge(beast, 1)];
    }
    const shift = this.samples < 2 || Math.floor(time * 80) !== Math.floor(this.last * 80);
    this.last = time;
    this.previous.copy(f);
    if (shift) {
      this.samples = Math.min(count, this.samples + 1);
      this.times.copyWithin(1, 0, this.samples - 1);
      this.loads.copyWithin(1, 0, this.samples - 1);
    }
    this.times[0] = time;
    this.loads[0] = load;
    const { position, direction, density } = this.mesh.geometry.attributes;
    let peak = 0;
    for (let i = 0; i < this.samples; i++) peak = Math.max(peak, this.loads[i]);
    if (peak < 0.003) {
      this.mesh.visible = false;
      this.samples = 0;
      return;
    }
    for (let side = 0; side < 2; side++) {
      const points = this.positions[side];
      if (shift) {
        const head = points[this.samples - 1];
        points.copyWithin(1, 0, this.samples - 1);
        points[0] = head;
      }
      const { offset, bone } = this.tips[side];
      bone.localToWorld(points[0].copy(offset));
      for (let i = 0; i < this.samples; i++) {
        const age = (time - this.times[i]) / life;
        const a = points[Math.max(0, i - 1)], b = points[Math.min(this.samples - 1, i + 1)];
        const t = this.vector.subVectors(b, a);
        const p = points[i];
        const phase = 32*this.times[i] + 53*side;
        const x = p.x + age*age*(0.51 + 0.36*Math.sin(phase*.49));
        const y = p.y - age*age*(0.55 + 0.24*Math.cos(phase*.6));
        const k = (side * count + i) * 2;
        for (let j = 0; j < 2; j++) {
          position.setXYZ(k+j, x, y, p.z);
          direction.setXYZ(k+j, t.x, t.y, t.z);
          density.setXYZW(k+j, age, 2*j-1, this.loads[i], phase);
        }
      }
    }
    this.mesh.visible = this.samples > 1;
    this.mesh.geometry.setDrawRange(0, (this.samples - 1) * 12);
    this.mesh.material.uniforms.night.value = night;
    position.needsUpdate = direction.needsUpdate = density.needsUpdate = true;
  }
}
