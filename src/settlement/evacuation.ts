import * as T from 'three';

import type { Air } from '../scene/air';
import { V } from '../scene/kit';
import { clamp, ease } from '../sim/course';
import { escape, roadLength } from '../sim/town';

const coats = [0x805338,0x32535a,0x6e3441,0x76817b,0x724d4c,0x64674e,0x74401d];
const wool = [0xe0ad6f,0x81acb6,0xc9613d];
const faces = [0x865433,0xe7af85,0xc58b62,0x9d6645];
const soot = 0x2c2626, boot = 0x47352c;
const up = V(0,1,0);

// One draw for all articulated bodies, one for their soft contact shadows.
// Steps follow distance travelled, so the column pauses if the road is blocked.
export class Evacuation {
  readonly people = new T.InstancedMesh(new T.SphereGeometry(1,6,4),
    new T.MeshStandardMaterial({ roughness: .89, flatShading: true }), 640);
  private shadows = new T.InstancedMesh(new T.PlaneGeometry(2,2).rotateX(-Math.PI/2),
    new T.ShaderMaterial({
      transparent: true, depthWrite: false,
      vertexShader: `varying vec2 offset;
        void main(){
          offset=uv*2.-1.;
          gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
        }`,
      fragmentShader: `varying vec2 offset;
        void main(){
          gl_FragColor=vec4(.012,.007,.005,.66*(1.-smoothstep(0.,1.,dot(offset,offset))));
        }`
    }), 30);
  private count = 0;
  private start = V();
  private end = V();
  private delta = V();
  private matrix = new T.Matrix4();
  private direction = new T.Quaternion();
  private color = new T.Color();
  private x = 0;
  private z = 0;
  private dx = 0;
  private dz = 0;
  private y = 0;
  private scale = 1;

  constructor() {
    this.people.name = 'Road to the mine';
    this.people.frustumCulled = false;
    this.people.instanceMatrix.setUsage(T.DynamicDrawUsage);
    this.people.count = 0;
    this.shadows.name = 'Contact shadows';
    this.shadows.frustumCulled = false;
    this.shadows.instanceMatrix.setUsage(T.DynamicDrawUsage);
    this.shadows.count = 0;
    this.people.add(this.shadows);
  }

  private at(v: T.Vector3, x: number, y: number, z: number) {
    return v.set(this.x+(x*this.dz+z*this.dx)*this.scale, this.y+y*this.scale,
      this.z+(z*this.dz-x*this.dx)*this.scale);
  }

  private limb(x: number, y: number, z: number, a: number, b: number, c: number, width: number, tint: number) {
    this.at(this.start,x,y,z);
    this.at(this.end,a,b,c);
    const d = this.delta.subVectors(this.end,this.start);
    const r = width*this.scale;
    const length = d.length()*.5+r*.47;
    this.direction.setFromUnitVectors(up,d.normalize());
    this.matrix.compose(this.start.lerp(this.end,.5),this.direction,d.set(r,length,r));
    this.people.setMatrixAt(this.count,this.matrix);
    this.people.setColorAt(this.count++,this.color.setHex(tint));
  }

  update(time: number, progress: number[], air: Air, detailed = true) {
    this.count = this.shadows.count = 0;
    this.shadows.visible = detailed;
    for (let group = 0; group < 3; group++) {
      const u = progress[group] ?? 0;
      if (u < 0 || u >= 1) continue;
      for (let i = 0; i < 10; i++) {
        const lead = i===0, id = i + 10*group;
        const station = roadLength*u + (2-Math.floor(i/2))*1.86 + .46*Math.sin(4*id) + 8*ease((u-.946)/.054);
        const at = clamp(station/roadLength), p = escape(at);
        const a = escape(at-.005), b = escape(at+.005);
        const horizontal = Math.hypot(b.x-a.x,b.z-a.z);
        this.dx = (b.x-a.x)/horizontal;
        this.dz = (b.z-a.z)/horizontal;
        const lane = (group-1)*(2.56-.65*ease((51-p.x)/15)) + (i%2 ? .52 : -.52) + .17*Math.sin(time*.96+id);
        const beyond = station - at*roadLength;
        this.x = p.x + this.dz*lane + this.dx*beyond;
        this.z = p.z - this.dx*lane + this.dz*beyond;
        this.y = p.y+.031;
        this.scale = .94+.1*Math.cos(id*1.93);
        this.matrix.makeScale(.75,1,.53).setPosition(this.x,this.y-.013,this.z);
        this.shadows.setMatrixAt(this.shadows.count++,this.matrix);
        const gait = station*3.95+1.68*id, run = ease(u*200);
        const bob = .072*run*Math.abs(Math.sin(gait))+.016*Math.sin(time*3+id);
        const coat = coats[id%coats.length], face = faces[id%faces.length];
        for (const s of [-1,1]) {
          const stride = s*run*Math.sin(gait), lift = Math.max(0,s*run*Math.cos(gait));
          const knee = .49+lift*.17, forward = .097+.19*stride;
          const ankle = .14+.26*lift, foot = .42*stride-.12*lift;
          if (!detailed) {
            this.limb(s*.105,.91+bob,0,s*.121,ankle,foot,.108,soot);
            continue;
          }
          this.limb(s*.105,.91+bob,0,s*.115,knee,forward,.099,soot);
          this.limb(s*.115,knee,forward,s*.121,ankle,foot,.076,boot);
          this.limb(s*.121,ankle-.042,foot-.058,s*.121,ankle-.049,foot+.154,.083,soot);
          this.limb(s*.215,1.39+bob,.13,s*.278,1.12+bob,-.24*stride,.093,coat);
          const torch = lead&&s>0;
          const hand = torch ? 1.52 : 1.14+bob, reach = torch ? .272 : .271-.29*stride;
          this.limb(s*.278,1.12+bob,-.24*stride,s*.291,hand,reach,.079,coat);
          this.limb(s*.291,hand,reach,s*.291,hand+.046,reach+.079,.064,face);
        }
        this.limb(0,.84+bob,-.05,0,1.35+bob,.14,.243,coat);
        if (detailed) {
          this.limb(0,1.27+bob,-.049,0,.72+bob,-.21-.071*run,.187,lead ? wool[group] : coat);
          this.limb(-.084,1.46+bob,.166,.084,1.46+bob,.166,.12,wool[group]);
        }
        this.limb(0,1.553+bob,.194,0,1.702+bob,.246,.147,face);
        if (detailed) this.limb(0,1.61+bob,.127,0,1.752+bob,.174,.162,i%3 ? boot : wool[group]);
        if (lead) {
          this.limb(.291,1.34,.24,.291,2.33,.34,.043,boot);
          const tip = this.at(this.end,.291,2.48,.34);
          air.flame.put(tip.x,tip.y,tip.z,.62,.97,1,id,1,1,1);
          air.motes.put(tip.x,tip.y,tip.z,2.61,2.73,.34,id,2.69,1.28,.26);
        }
      }
    }
    this.shadows.instanceMatrix.needsUpdate = true;
    this.people.count = this.count;
    this.people.instanceMatrix.needsUpdate = true;
    if (this.people.instanceColor) this.people.instanceColor.needsUpdate = true;
  }
}
