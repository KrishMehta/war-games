import * as T from 'three';

import { random } from '../scene/kit';
import { clamp, mix, PI, TAU } from '../sim/course';
import type { Ground } from '../sim/land';
import { carts, escape, ledges, ridgeWall, stalls, terraces, timbers, town, type Plan } from '../sim/town';
import { Mason, black, brass, canvas, cavity, cobbles, lamp, limestone, seal, soil, stone, strata, vault, wood, type P } from './mason';

const timber = 0x86593b, ash = 0x786357;

// Reuse the valley's moving crowns at the precise positions in the survey.
// Extending the roots slightly keeps the trunks seated in the broken ledges.
export function shelfPines(scene: T.Scene) {
  const base = scene.getObjectByName('Fir, spruce and larch 5') as T.Mesh;
  const geometry = new T.InstancedBufferGeometry();
  const rand = random(337);
  const roots: number[] = [], meta: number[] = [];
  for (const { pines } of ledges()) for (const p of pines) {
    roots.push(p.x,town.y+p.y-.67,p.z);
    meta.push(p.height+.67,Math.floor(rand()*8),.26+.38*rand());
  }
  geometry.setAttribute('position',base.geometry.attributes.position);
  geometry.setIndex(base.geometry.index);
  geometry.setAttribute('root',new T.InstancedBufferAttribute(new Float32Array(roots),3));
  geometry.setAttribute('tree',new T.InstancedBufferAttribute(new Float32Array(meta),3));
  geometry.instanceCount = roots.length/3;
  geometry.boundingSphere = new T.Sphere(new T.Vector3(town.x,town.y,town.z),182);
  const mesh = new T.Mesh(geometry,base.material);
  mesh.name = 'Pines below the parapet';
  mesh.renderOrder = base.renderOrder;
  return mesh;
}

function outcrops(m: Mason) {
  const rand = random(337);
  for (const { wall } of ledges()) {
    wall.forEach((a,i) => {
      const b = wall[(i+1)%wall.length];
      for (let j = 1; j < a.length; j++) {
        m.quad(a[j-1],b[j-1],b[j],a[j],strata,0xdfd9d0,1,1,.85+.22*rand());
      }
    });
  }
}

export function shelf(m: Mason, land: Ground, index: number) {
  if (index===0) outcrops(m);
  const rand = random(357+index), edge = terraces[index];
  const centre: P = index ? [22,-.136,-212] : [168,-.136,-207];
  const wall: Plan[] = [];
  for (let i = 0; i < edge.length; i++) {
    const [x,z] = edge[i], [a,b] = edge[(i+1)%edge.length];
    const count = Math.ceil(Math.hypot(a-x,b-z)/5.06);
    for (let j = 0; j < count; j++) wall.push([mix(x,a,j/count), mix(z,b,j/count)]);
  }
  const cliff = wall.map(([x,z], i) => {
    const [a,b] = wall[(i+wall.length-1)%wall.length], [c,d] = wall[(i+1)%wall.length];
    const nx = (d-b)/Math.hypot(c-a,d-b), nz = (a-c)/Math.hypot(c-a,d-b);
    const cut: P[] = [[x,-.136,z], [x,-2.6,z], [x-.29*nx,-3.04,z-.29*nz], [x+nx,-11.1,z+nz]];
    const floor = Math.min(land.base(x,z),land.base(x+8*nx,z+8*nz),land.base(x+17*nx,z+17*nz));
    const depth = town.y-floor+23;
    for (let j = 0; j <= 17; j++) {
      const h = 8.88 + (j/17)**1.28*depth;
      const fold = Math.sin(0.26*h + .14*x - .091*z);
      const r = clamp((h-4)*.21,1.39,17.6) * (.81+.19*rand() + fold*.07);
      cut.push([x+nx*r,-h+fold*1.45+rand()*1.51,z+nz*r]);
    }
    return cut;
  });
  for (let i = 0; i < cliff.length; i++) {
    const p = cliff[i], q = cliff[(i+1)%cliff.length];
    m.quad(p[0],q[0],centre,centre,soil);
    for (let j = 1; j < p.length; j++) {
      const slot = j===1 ? vault : j===2 ? limestone : j===3 ? stone : strata;
      m.quad(p[j],q[j],q[j-1],p[j-1],slot,0xf1e4d6,.89,j===3 ? 1.44 : .53,.77+rand()*.25);
    }
    const [x,,z] = p[0], [u,,v] = q[0];
    const crossing = x>51 && x<95 && Math.abs(z+211)<9;
    if (!crossing) {
      m.beam([x,.13,z],[u,.13,v],.64,stone,0xc5b39b,.91);
      m.detail = true;
      m.beam([x,.66,z],[u,.66,v],.84,limestone,0xdfcdb4,.18);
      if (i%3===0) {
        m.taper(x,-13,z,2.45,13.4,2.41,1.34,1.18,vault);
        m.box(x,.42,z,1.4,.53,1.34,limestone);
      }
      m.detail = false;
    }
  }
}

export function bridge(m: Mason) {
  m.box(73,-1.84,-211,39,1.69,11.8,stone);
  for (const x of [55,73,91]) {
    m.taper(x,-74,-211,6.3,67.5,14.4,2.3,10.82,vault,0xd0b598);
    for (const y of [-32.55,-13.64]) m.box(x,y,-211,4.76,.92,13.5,limestone);
  }
  for (const cx of [64,82]) {
    for (const centre of [-11.8,-31]) for (let i = 0; i < 19; i++) {
      const arch = (j: number, s: number, inset = 0, lip = 0): P => {
        const a = j*PI/19;
        return [cx+(7.83+inset)*Math.cos(a),centre+(8.93+inset)*Math.sin(a),-211+s*(5.42+lip)];
      };
      for (const s of [-1,1]) {
        const a = arch(i,s), b = arch(i+1,s);
        const y = centre > -20 ? -1.69 : centre+10.51;
        m.quad(a,b,[b[0],y,b[2]],[a[0],y,a[2]],vault,0xdfcdb8,.23,1.5);
        m.quad(arch(i,s,0,.11),arch(i+1,s,0,.11),arch(i+1,s,1.1,.17),arch(i,s,1.1,.17),
          limestone,0xd1bda6,.37,.24,i%2 ? .76 : 1.12);
      }
      m.quad(arch(i,-1),arch(i,1),arch(i+1,1),arch(i+1,-1),vault,ash,1.9,.41);
    }
  }
  // Close the gaps over the keystones where both arch rings meet the pier.
  for (const side of [-1,1]) {
    const z = -211 + side*5.39;
    m.front(73,-8.19,z,2.75,6.51,vault,0xb5987a,1,1.6);
    m.front(73,-28.91,z,2.75,8.43,vault,0xb5987a,1,1.8);
    for (const x of [55,73,91]) {
      m.taper(x,-11.35,z,1.99,9.64,1.02,1.56,.59,stone,0xd3bb9b);
      m.box(x,-2.41,z,1.99,.43,1.09,limestone,0xd6c49c);
    }
  }
  for (const z of [-216.63,-205.37]) {
    m.box(73,-.18,z,38.46,1.14,.58,stone);
    m.box(73,.95,z,38.95,.25,.81,limestone);
    for (let x = 55; x <= 92; x+=6) m.box(x,0,z,.88,1.44,.96,vault);
  }
}

function strip(m: Mason, a: Plan, b: Plan, w: number, y: number) {
  const dx = b[0]-a[0], dz = b[1]-a[1], l = Math.hypot(dx,dz);
  const p = ([x,z]: Plan, sign: number): P => [x+sign*dz*w/l, y, z-sign*dx*w/l];
  m.quad(p(a,-1),p(a,1),p(b,1),p(b,-1),cobbles,0xdbb99b);
}

export function streets(m: Mason) {
  const alleys: Plan[][] = [
    [[103,-213],[100,-234],[116,-259]], [[123,-213],[122,-245],[120,-257]],
    [[136,-210],[135,-258]], [[149,-205],[149,-265]], [[172,-208],[173,-226],[174,-245]],
    [[185,-220],[202,-233],[226,-240]], [[204,-224],[221,-215],[234,-203]],
    [[143,-203],[137,-189],[137,-167],[160,-154]], [[120,-208],[121,-194],[122,-177]],
    [[181,-214],[178,-195],[179,-175],[190,-159]], [[198,-212],[195,-189],[201,-169]],
    [[161,-203],[165,-188],[165,-153]], [[212,-223],[206,-183],[220,-168]],
    [[37,-211],[39,-190],[35,-179]], [[27,-211],[25,-218],[24,-245]], [[52,-211],[53,-238]]
  ];
  alleys.forEach((points,i) => {
    for (let j = 1; j < points.length; j++) strip(m,points[j-1],points[j],2.06,-.07+i*.002);
  });
  const road = (i: number, side: number): P => {
    const p = escape(i/60), before = escape((i-.5)/60), after = escape((i+.5)/60);
    const dx = after.x-before.x, dz = after.z-before.z, len = Math.hypot(dx,dz);
    return [p.x+dz*side/len,0,p.z-dx*side/len];
  };
  for (let i = 0; i < 60; i++) {
    m.quad(road(i,-5.36),road(i,5.36),road(i+1,5.36),road(i+1,-5.36),cobbles,0xf6d8ad);
    m.detail = true;
    for (const s of [-1,1]) m.beam(road(i,s*5.25),road(i+1,s*5.25),.39,limestone,0xc6b495,.21);
    m.detail = false;
  }
  m.box(210,-.161,-228,22,.13,17.41,cobbles);
  m.box(131,-.181,-202,24,.15,12.4,cobbles);
  m.detail = true;
  const awning = (x: number,z: number,angle: number,tint: number) => {
    m.place(x,z,angle);
    m.box(0,-.19,0,4.68,1.08,1.48,wood,timber);
    m.box(0,.89,0,4.97,.14,1.76,wood);
    for (const s of [-1,1]) {
      m.box(s*2.23,-.15,0,.17,3.58,.17,wood,ash);
      m.quad([-2.7,2.34,s*1.73],[2.7,2.34,s*1.73],[2.7,3.43,0],[-2.7,3.43,0],canvas,tint);
      m.front(0,2.02,s*1.73,5.4,.33,canvas,tint);
      m.drum(s*1.45,1.03,.11,.31,.45,.48,7,wood,0x986954);
      m.drum(s*1.45,1.51,.11,.41,.21,.17,7,soil,0xb7934c);
    }
    m.box(0,3.34,0,5.71,.16,.16,wood);
  };
  for (const [x,z,angle,tint] of stalls) awning(x,z,angle,tint);

  // Stone well by the clock square, stacks of pit props in the freight yard.
  m.place(133,-200.29);
  m.drum(0,-.16,0,2.22,1.92,.46,12,vault);
  m.drum(0,.29,0,1.54,1.54,.92,12,stone);
  m.drum(0,1.2,0,1.32,1.32,.06,12,black);
  for (const s of [-1,1]) m.box(s*1.57,.21,0,.24,3.34,.23,wood,timber);
  m.box(0,3.43,0,3.94,.29,.31,wood);
  m.box(0,1.47,0,.05,1.98,.06,black);
  m.drum(0,1.34,0,.28,.34,.42,8,wood,timber);
  for (const [x,z,a] of timbers) {
    m.place(x,z,a);
    for (let i=0; i<7; i++) m.box(0,-.11+i*.31,0,6.13-i*.22,.28,2.59-i*.17,wood,timber);
    for (const s of [-1,1]) m.box(s*1.82,0,0,.13,2.07,1.84,black);
  }
  m.place();
  m.detail = false;
}

function cart(m: Mason, x: number, z: number) {
  m.place(x,z);
  const rand = random(7343);
  m.taper(0,.5,0,2.17,1.21,1.45,3.12,1.96,wood,0xd5a270);
  for (const s of [-1,1]) {
    for (let i=0; i<4; i++) {
      const w = 1.1+.12*i, h = .51+.287*i;
      m.box(0,h,s*(.74+i*.066),2*w,.25,.085,wood,0xe3c48a);
      m.box(w*s,h,0,.112,.25,1.54+i*.13,wood,0xe3c48a);
    }
    m.beam([s*1.14,.51,-.76],[s*1.14,.51,.76],.105,brass);
    for (const q of [-1,1]) {
      m.beam([s*1.08,.51,q*.76],[s*1.57,1.68,q*.98],.101,black);
    }
  }
  m.box(0,1.67,0,3.19,.13,2.08,black);
  for (let i = 0; i < 13; i++) m.drum(rand()*2.39-1.2,1.8,rand()*1.15-.575,
    .49,.23,.16+rand()*.49,5,strata,0xb8a79b);
  for (const s of [-1,1]) {
    m.beam([s*.86,.52,-.78],[s*1.23,1.78,-1.04],.16,black);
    m.beam([s*.86,.52,.78],[s*1.23,1.78,1.04],.16,black);
    for (const q of [-1,1]) {
      const center: P = [s*.84,.51,q*.91];
      for (let j = 0; j < 12; j++) {
        const rim = (k: number): P => [center[0]+.46*Math.sin(k*TAU/12),.51+.46*Math.cos(k*TAU/12),q*.91];
        m.quad(rim(j),rim(j+1),center,center,black,0x837155);
      }
      m.box(s*.84,.39,q*.91,.24,.24,.19,brass);
    }
  }
  m.place();
}

export function quarry(m: Mason) {
  const rand = random(911);
  const wall = ridgeWall();
  for (let i = 0; i < wall.length; i++) {
    const a = wall[i], b = wall[(i+1)%wall.length];
    const open = a[0][0]===17 && a[0][2]===-216;
    for (let j = open ? 1 : 0; j < a.length-1; j++) {
      m.quad(a[j],b[j],b[j+1],a[j+1],strata,0xe5dfd3,1,1,.88+rand()*.19);
    }
  }
  // An actual opening through the first courses of rock, then a receding
  // tunnel with sleeper timbers, lanterns and a dark bend beyond the rails.
  m.place(17,-211,PI/2);
  m.front(0,-.1,-21,10.3,11.2,cavity,0x0a0906);
  m.box(0,-.28,-8.7,11,.3,22.42,stone,ash);
  for (const s of [-1,1]) {
    m.box(s*5.16,0,-9.67,.52,10.56,22.8,vault,ash);
    m.taper(s*6.71,-.1,.39,3.24,13.6,3.23,2.71,2.73,vault,0xcfbea1);
    m.box(s*6.71,13.43,.39,3.44,.72,3.37,limestone);
    m.box(s*6.71,2.72,1.93,.73,8.35,.44,brass);
    m.box(s*6.71,3.16,2.15,.38,7.14,.34,lamp);
    for (let i=0; i<4; i++) m.box(s*6.71,3.05+i*2.43,2.15,1.19,.29,.61,black);
  }
  m.box(0,9.96,-9.67,10.62,.78,22.93,vault,0x30261e);
  for (let depth = 1.9; depth >= -20; depth-=3.82) {
    for (const s of [-1,1]) {
      m.beam([s*4.85,0,depth],[s*4.43,9.63,depth],.77,wood,timber);
      m.beam([s*4.58,5.81,depth],[s*1.72,9.62,depth],.61,wood,timber);
      m.box(s*4.72,2.24,depth,.87,.41,.86,black);
    }
    m.box(0,9.18,depth,10.41,.79,.84,wood,timber);
    m.box(0,8.42,depth,.46,.69,.48,lamp);
    m.box(0,8.35,depth,.68,.13,.71,brass);
    m.box(0,9.02,depth,.68,.13,.71,black);
    for (const s of [-1,1]) m.box(s*.221,8.47,depth+.23,.063,.58,.062,black);
  }
  m.box(0,9.9,1,16.44,3.14,2.74,wood,timber);
  m.box(0,12.98,1,16.74,.53,3.18,black);
  // The enamel sign hangs proud of the lintel and truss.
  m.box(0,9.02,2.59,5.83,5.84,.28,black);
  m.front(0,9.09,2.75,5.68,5.68,seal);
  m.detail = true;
  for (const s of [-1,1]) {
    m.box(0,11.9+2.85*s,2.76,5.91,.14,.21,brass);
    m.box(2.86*s,9.02,2.76,.13,5.89,.21,brass);
    m.box(6.71*s,2.99,2.37,.085,7.39,.095,black);
    for (let i = 0; i < 3; i++) {
      const y = 3.19 + 2.43*i;
      for (const j of [-1,1]) m.beam([6.71*s-.45*j,y,2.39],[6.71*s+.45*j,y+2.21,2.39],.083,black);
    }
  }
  m.detail = false;
  for (const s of [-1,1]) {
    m.beam([0,16.31,2.37],[s*9.32,12.85,2.37],.59,wood);
    m.beam([s*8.12,10.11,2.49],[s*3.11,13.18,2.49],.34,brass);
  }
  m.place();
  for (const z of [-215.12,-206.88]) {
    for (let x=1; x<=43; x+=1.18) m.box(x,.016,z,.26,.09,2.24,wood,0xc49a75);
    for (const s of [-1,1]) m.box(21.9,.096,z+s*.76,42.48,.13,.15,black);
  }
  m.detail = true;
  for (const [x,z] of carts) cart(m,x,z);
  m.detail = false;
}
