import * as T from 'three';

import type { Air } from '../scene/air';
import { clamp, ease, TAU } from '../sim/course';
import { escape, roadLength } from '../sim/town';
import { figure, garments } from './miners';

const coats = [0x966342,0x456365,0x703f3a,0x958573,0x68433b,0x6e7358,0x794b2e];
const wool = [0xe0ad6f,0x81acb6,0xc9613d];
const hoods = [0x866247,0x625041,0x536864,0x8f4136,0x817962,0x6b573f,0x646345];
const capacity = 30;
const dynamic = (size: number) =>
  new T.InstancedBufferAttribute(new Float32Array(capacity*size),size).setUsage(T.DynamicDrawUsage);

export class Evacuation {
  readonly torches = Array.from({length: 3}, () => new T.Vector4(0,0,0,0));
  readonly people = new T.InstancedMesh(figure(),garments(this.torches),capacity);
  private readonly gait = dynamic(4);
  private readonly hood = dynamic(3);
  private readonly shadows = new T.InstancedMesh(new T.PlaneGeometry(2,2).rotateX(-Math.PI/2),
    new T.ShaderMaterial({
      transparent: true, depthWrite: false,
      vertexShader: `varying vec2 offset;
        void main(){
          offset=uv*2.-1.;
          gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
        }`,
      fragmentShader: `varying vec2 offset;
        void main(){
          vec2 heel=offset*vec2(1.37,1.97);
          float contact=1.-smoothstep(0.,.76,dot(heel,heel));
          float shade=1.-smoothstep(.01,1.,dot(offset,offset));
          gl_FragColor=vec4(.014,.009,.008,.37*shade+.48*contact);
        }`
    }), capacity);
  private readonly matrix = new T.Matrix4();
  private readonly color = new T.Color();
  private readonly tip = new T.Vector3();

  constructor() {
    this.people.name = 'Road to the mine';
    this.people.geometry.setAttribute('gait',this.gait);
    this.people.geometry.setAttribute('hood',this.hood);
    this.people.frustumCulled = false;
    // The border flight sees the empty road before any civilians spawn.
    // Declare the color attribute before Three compiles the first frame.
    this.people.instanceColor = dynamic(3);
    this.people.instanceMatrix.setUsage(T.DynamicDrawUsage);
    this.people.count = 0;
    this.shadows.name = 'Contact shadows';
    this.shadows.frustumCulled = false;
    this.shadows.instanceMatrix.setUsage(T.DynamicDrawUsage);
    this.shadows.count = 0;
    this.people.add(this.shadows);
  }

  update(time: number, progress: number[], air: Air, detailed = true) {
    const { people, shadows, matrix } = this;
    const g = people.geometry;
    g.setDrawRange(detailed ? 0 : g.userData.close,detailed ? g.userData.close : g.userData.wide);
    shadows.visible = detailed;
    let count = 0;
    for (let group = 0; group < 3; group++) {
      const u = progress[group] ?? -1;
      this.torches[group].w = 0;
      if (u < 0 || u >= 1) continue;
      for (let i = 0; i < 10; i++) {
        const lead = i===0, id = i + 10*group;
        const station = roadLength*u + (2-Math.floor(i/2))*1.86 + .46*Math.sin(4*id) + 8*ease((u-.946)/.054);
        const at = clamp(station/roadLength), p = escape(at);
        const a = escape(at-.005), b = escape(at+.005);
        const horizontal = Math.hypot(b.x-a.x,b.z-a.z);
        const dx = (b.x-a.x)/horizontal, dz = (b.z-a.z)/horizontal;
        const narrow = ease((51-p.x)/15);
        const lane = (group-1)*(2.56-.65*narrow) + (i%2 ? .53 : -.53)
          + (.22-.067*narrow)*Math.sin(id*2.56+station*.39);
        const beyond = station - at*roadLength;
        const x = p.x + dz*lane + dx*beyond, z = p.z - dx*lane + dz*beyond;
        const size = .97+.102*Math.cos(id*1.93);
        const width = size*(1.065+.13*Math.sin(id*7));
        // A full stride is 2.394 m at unit scale. Both feet stop when
        // progress stops, even if the town clock is still running.
        const phase = station/(2.394*size)+.57*id;
        const bob = .034*Math.cos(TAU*(2*phase+.125));
        this.gait.setXYZW(count,phase-Math.floor(phase),bob,((id*19+11)%31)/31,lead?1:0);
        this.color.setHex(lead ? wool[group] : hoods[(id+2)%hoods.length]);
        this.hood.setXYZ(count,this.color.r,this.color.g,this.color.b);
        matrix.set(
          dz*width,0,dx*size,x,
          0,size,0,p.y+.007,
          -dx*width,0,dz*size,z,
          0,0,0,1
        );
        people.setMatrixAt(count,matrix);
        people.setColorAt(count,this.color.setHex(coats[id%coats.length]));
        if (lead) {
          const tip = this.tip.set(.235,2.196+bob,.451).applyMatrix4(matrix);
          const flame = .93+.065*Math.sin(time*12.7+id);
          this.torches[group].set(tip.x,tip.y,tip.z,flame);
          air.flame.put(tip.x,tip.y,tip.z,.58,.91,1,id,1,1,1);
          air.motes.put(tip.x,tip.y,tip.z,2.16,2.27,.236*flame,id,2.51,1.02,.15);
        }
        matrix.set(
          dz*.47,0,dx*.88,x,
          0,1,0,p.y+.026,
          -dx*.47,0,dz*.88,z,
          0,0,0,1
        );
        shadows.setMatrixAt(count++,matrix);
      }
    }
    people.count = shadows.count = count;
    this.gait.needsUpdate = this.hood.needsUpdate = true;
    people.instanceMatrix.needsUpdate = shadows.instanceMatrix.needsUpdate = true;
    if (people.instanceColor) people.instanceColor.needsUpdate = true;
  }
}
