import * as T from 'three';

import { bridge, quarry, shelf, shelfPines, streets } from '../settlement/basin';
import { Evacuation } from '../settlement/evacuation';
import { black, brass, lamp, Mason, stone } from '../settlement/mason';
import { belfry, foundry, headframe, house, mill, sails } from '../settlement/roofs';
import { streetLight, sunDepth } from '../settlement/sun';
import { surfaces } from '../settlement/surfaces';
import { clamp, ease, type Point } from '../sim/course';
import { distance, type Ground } from '../sim/land';
import { houses, sites, streetlights, town } from '../sim/town';
import type { Air } from './air';
import { random } from './kit';
import type { Stage } from './stage';

const fires = [3,13,17,33,43,60];

export class Resson {
  readonly root = new T.Group();
  private readonly material: T.ShaderMaterial;
  private readonly quarters: T.Mesh[] = [];
  private readonly lamps: Point[] = [];
  private readonly smoke: Point[] = [];
  private readonly millWheel: T.Mesh;
  private readonly crowd = new Evacuation();

  constructor(stage: Stage, land: Ground) {
    this.root.name = 'Resson';
    this.material = surfaces(stage,this.crowd.torches);
    const district = (name: string, build: (m: Mason) => void) => {
      const mason = new Mason();
      build(mason);
      const mesh = mason.mesh(name,this.material);
      this.quarters.push(mesh);
      this.root.add(mesh);
    };
    district('The old crossing', m => {
      shelf(m,land,0);
      shelf(m,land,1);
      bridge(m);
      streets(m);
      this.streetlights(m);
    });
    district('The silver workings', m => {
      quarry(m);
      headframe(m);
      houses.forEach((h,i) => { if (h.x<90) house(m,h,i,fires.includes(i)); });
    });
    district('The foundry', m => {
      foundry(m);
      houses.forEach((h,i) => { if (h.x>90 && h.z < -214) house(m,h,i,fires.includes(i)); });
    });
    district('Clock square', m => {
      belfry(m);
      mill(m);
      houses.forEach((h,i) => { if (h.x>90 && h.z >= -214) house(m,h,i,fires.includes(i)); });
    });
    this.material.uniforms.sunMap.value = sunDepth(this.quarters);
    for (let depth=1.9; depth >= -20; depth-=3.82) {
      this.lamps.push({x:17+depth,y:town.y+8.7,z:-211});
    }
    this.material.uniforms.streetMap.value = streetLight(this.lamps);
    const rotor = new Mason();
    sails(rotor);
    this.millWheel = rotor.mesh('Flour mill sails',this.material);
    this.millWheel.position.set(sites[2].x,town.y+18.62,sites[2].z-7.38);
    this.root.add(this.millWheel,this.crowd.people,shelfPines(stage.scene));
    for (let i = 0; i < houses.length; i+=5) {
      const h = houses[i];
      const x = (h.width/2+.62)*.53, z = (h.depth/2+.59)*.46;
      this.smoke.push({ x: h.x+x*Math.cos(h.yaw)+z*Math.sin(h.yaw), y: town.y+h.eaves+h.pitch+1,
        z: h.z+z*Math.cos(h.yaw)-x*Math.sin(h.yaw) });
    }
    stage.scene.add(this.root);
  }

  private streetlights(m: Mason) {
    m.place();
    for (const [x,z] of streetlights) {
      m.box(x,0,z,.76,.79,.78,stone);
      m.box(x,.61,z,.22,3.17,.23,black);
      m.drum(x,3.64,z,.47,.39,.27,6,brass);
      m.drum(x,3.91,z,.39,.48,.87,6,lamp);
      m.drum(x,4.78,z,.57,0,.62,6,black);
      m.detail = true;
      m.drum(x,4.75,z,.54,.55,.085,6,brass);
      for (let j = 0; j < 6; j++) {
        const a = Math.PI*j/3, dx = Math.sin(a), dz = Math.cos(a);
        m.beam([x+dx*.39,3.91,z+dz*.39],[x+dx*.49,4.76,z+dz*.49],.062,black);
      }
      m.drum(x,4.38,z,.47,.48,.051,6,black);
      m.detail = false;
      this.lamps.push({x,y:town.y+4.25,z});
    }
    for (const z of [-217.7,-204.3]) this.lamps.push({x:19.4,y:town.y+7,z});
  }

  update(t: number, camera: T.PerspectiveCamera, air: Air, progress: number[], intensity: number) {
    if (!this.root.visible) return;
    const d = distance(camera.position,town);
    this.material.uniforms.weatherTime.value = t;
    for (const mesh of this.quarters) {
      const g = mesh.geometry;
      g.setDrawRange(0,d<278 ? Infinity : g.userData.coarse);
    }
    this.millWheel.rotation.z = t*.305+.42;
    this.crowd.people.visible = d<528;
    if (this.crowd.people.visible) this.crowd.update(t,progress,air,d<157);
    else for (const light of this.crowd.torches) light.w = 0;
    for (let i = 0; i < fires.length; i++) {
      const h = houses[fires[i]];
      const x = h.x, y = town.y+h.eaves+h.pitch, z = h.z;
      const strength = ease((intensity-.068*i)*1.5);
      const glint = .88+.12*Math.sin(t*14.01+i);
      const point: T.Vector4 = this.material.uniforms.fires.value[i];
      point.set(x,y+2.61,z,glint*strength);
      if (strength>0 && d<1220) this.blaze(t,air,point,i,strength);
    }
    if (d>618) return;
    for (const {x,y,z} of this.lamps) {
      air.motes.put(x,y,z,3.12,3.53,.078+.018*Math.sin(t*8+x),x,3.59,1.12,.2);
    }
    for (const p of this.smoke) for (let j = 0; j < 6; j++) {
      const u = (t*.137 + j/6 + p.x*.07)%1;
      const r = 1.5+u*6.2;
      air.plume.put(p.x+u*u*7,p.y+u*10,p.z-u*1.74,r*1.27,r,.24*(1-u),p.z+j,.3,.31,.34);
    }
  }

  private blaze(t: number, air: Air, p: T.Vector4, id: number, strength: number) {
    const rand = random(381+id);
    for (let i = 0; i < 6; i++) {
      const x = p.x + (rand()-.5)*5.4, z = p.z+(rand()-.5)*6.93;
      const size = (3.51+rand()*6.81)*(.49+.59*strength);
      const base = p.y-3.18-Math.abs(x-p.x)*.54;
      air.flame.put(x,base+size*.37,z,size*.63,size,.91*strength,id+i*.37,1,1,1);
      air.motes.put(x,base+size*.24,z,size*1.36,size*1.46,.069*strength,id,3.71,.86,.08);
    }
    for (let i=0; i<26; i++) {
      const u = (t*(.105+.01*id)+i/26+id*.67)%1;
      const a = rand()-.5, b = rand()-.5;
      const x = p.x+u*u*41 + a*(3+u*13), z = p.z-u*u*11 + b*(4+u*17);
      const size = 5 + u*28;
      const ash = .032+.078*u;
      air.plume.put(x,p.y+u*(47+3*id),z,size*1.52,size*1.33,
        strength*.39*clamp((1-u)*1.94)*ease(u*13),id+i*.71,ash*.94,ash*.89,ash*.88);
      const ember = (u*3)%1;
      air.motes.put(p.x+ember*5+a*8,p.y+ember*11,p.z+b*8,.21,.39,
        strength*(1-ember),i,6,1.65,.17);
    }
  }
}
