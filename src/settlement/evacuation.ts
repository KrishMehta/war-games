import * as T from 'three';

import type { Air } from '../scene/air';
import { V } from '../scene/kit';
import { ease } from '../sim/course';
import { escape, roadLength } from '../sim/town';

const coats = [0x956447,0x366c7e,0x6e3441,0x829494,0x724d4c,0x64674e,0x74401d];
const wool = [0xe0ad6f,0x81acb6,0xc9613d];
const faces = [0x865433,0xe7af85,0xc58b62,0x9d6645];
const soot = 0x2c2626, boot = 0x47352c;
const up = V(0,1,0);

// Shared curved limbs keep the crowd to a single draw. Each pair of feet
// steps by distance travelled, so the column pauses when the road is blocked.
export class Evacuation {
  readonly people = new T.InstancedMesh(new T.SphereGeometry(1,6,4),
    new T.MeshStandardMaterial({ roughness: .89, flatShading: true }), 640);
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

  update(time: number, progress: number[], air: Air) {
    this.count = 0;
    for (let group = 0; group < 3; group++) {
      const u = progress[group] ?? 0;
      if (u < 0 || u >= 1) continue;
      for (let i = 0; i < 10; i++) {
        const lead = i===0, id = i + 10*group;
        const station = roadLength*u + (2-Math.floor(i/2))*1.86 + .46*Math.sin(4*id) + 8*ease((u-.946)/.054);
        const p = escape(station/roadLength);
        const a = escape((station-1)/roadLength), b = escape((station+1)/roadLength);
        const horizontal = Math.hypot(b.x-a.x,b.z-a.z);
        this.dx = horizontal ? (b.x-a.x)/horizontal : -1;
        this.dz = horizontal ? (b.z-a.z)/horizontal : 0;
        const lane = (group-1)*2.56 + (i%2 ? .52 : -.52) + .17*Math.sin(time*.96+id);
        this.x = p.x + this.dz*lane + Math.max(0,-station) - Math.max(0,station-roadLength);
        this.z = p.z - this.dx*lane;
        this.y = p.y+.04;
        this.scale = .94+.1*Math.cos(id*1.93);
        const gait = station*3.95+1.68*id, run = ease(u*200);
        const bob = .072*run*Math.abs(Math.sin(gait))+.016*Math.sin(time*3+id);
        const coat = coats[id%coats.length], face = faces[id%faces.length];
        for (const s of [-1,1]) {
          const stride = s*run*Math.sin(gait), lift = Math.max(0,s*run*Math.cos(gait));
          const knee = .49+lift*.17, forward = .097+.19*stride;
          const ankle = .14+.26*lift, foot = .42*stride-.12*lift;
          this.limb(s*.12,.91+bob,0,s*.14,knee,forward,.115,soot);
          this.limb(s*.14,knee,forward,s*.14,ankle,foot,.089,boot);
          this.limb(s*.14,ankle-.042,foot-.058,s*.14,ankle-.049,foot+.128,.096,soot);
          this.limb(s*.26,1.39+bob,.13,s*.32,1.12+bob,-.24*stride,.102,coat);
          this.limb(s*.32,1.12+bob,-.24*stride,s*.34,lead&&s>0 ? 1.56 : 1.14+bob,.271-.29*stride,.091,coat);
        }
        this.limb(0,.84+bob,-.05,0,1.35+bob,.14,.294,coat);
        this.limb(0,1.27+bob,-.073,0,.73+bob,-.31-.12*run,.218,lead ? wool[group] : coat);
        this.limb(0,1.54+bob,.194,0,1.72+bob,.246,.177,face);
        this.limb(0,1.6+bob,.109,0,1.76+bob,.17,.189,i%3 ? boot : wool[group]);
        if (lead) {
          this.limb(.34,1.34,.24,.34,2.33,.34,.043,boot);
          const tip = this.at(this.end,.34,2.48,.34);
          air.flame.put(tip.x,tip.y,tip.z,.62,.97,1,id,1,1,1);
          air.motes.put(tip.x,tip.y,tip.z,2.61,2.73,.34,id,2.69,1.28,.26);
        }
      }
    }
    this.people.count = this.count;
    this.people.instanceMatrix.needsUpdate = true;
    if (this.people.instanceColor) this.people.instanceColor.needsUpdate = true;
  }
}
