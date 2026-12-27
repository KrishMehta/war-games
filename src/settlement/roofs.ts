import { PI, TAU } from '../sim/course';
import { sites, town, type House } from '../sim/town';
import { Mason, black, brass, canvas, clock, door, gate, lamp, lancet, limestone,
  panel, seal, slate, slit, stone, vault, verdigris, wood, type P } from './mason';

const redTile = 23;
const oak = 0x9b785d, trim = 0xe1cbb3, beam = 0x684135;
const roofTiles = [slate, redTile, slate, verdigris, slate, redTile, slate, slate, redTile];
const plaster = [0xe1cfb2,0xdedcca,0xc4c2bb,0xd7a980,0xe9dcc1,0xc5b7a7];

export function house(m: Mason, h: House, i: number, burned: boolean) {
  const { x, z, width: w, depth: d, yaw, eaves: e } = h;
  const tint = plaster[i % plaster.length];
  const roof = roofTiles[i % roofTiles.length];
  const shingle = burned ? 0x775d54 : [0xe6e2e0,0xc8c7ca,0xdad3ca,0xc2d0cc][i%4];
  const top = e + h.pitch, r = w/2 + .62, depth = d/2 + .59;
  const floors = Math.max(1, Math.round((e - 2.65) / 2.82));
  m.place(x,z,yaw);
  m.box(0,-.26,0,w,3.19,d,i%3 ? vault : stone,trim);
  m.box(0,2.76,0,w+.36,.22,d+.36,wood,oak);
  for (let j = 0; j < 4; j++) {
    m.place(x,z,yaw+j*PI/2);
    const span = j%2 ? d : w, face = (j%2 ? w : d)/2;
    const count = Math.round(span/3.3);
    m.front(0,2.97,face+.12,span+.24,e-2.85,panel+(i*3+j)%5,tint,count,floors);
    m.front(0,.12,face+.02,span-.27,2.59,j%2 ? slit : i%3 ? lancet : gate,trim,count,1);
    // A drip edge and a narrow reveal catch the sun on the half-timbered storeys.
    m.detail = true;
    for (let level=1; level<floors; level++) {
      const y = 2.97+(e-2.85)*level/floors;
      m.box(0,y-.09,face+.15,span+.47,.135,.19,wood,oak);
    }
    if (h.x<90 && j%2) {
      for (const side of [-1,1]) {
        m.beam([side*(span*.5-.24),.64,face+.17],[side*(span*.5-.95),2.91,face+.17],.19,wood,beam);
      }
      // Enamelled miners' pendants hang from the gable at the street corner.
      if (i%2) {
        const u=span*.5-.43;
        m.box(u,4.18,face+.66,.107,.096,1.44,brass);
        const badge = seal+(i%3===1 ? 1 : 0);
        for (const side of [-1,1]) {
          const at = u+side*.043;
          m.quad([at,3.11,face+.32],[at,3.11,face+1.31],[at,4.1,face+1.31],[at,4.1,face+.32],badge);
        }
      }
    }
    m.detail = false;
    if (j===0 || j===2) {
      if (j===0) m.front(0,0,face+.055,span/count+.32,2.83,door,trim);
      const crest: P = [0,top,face+.121];
      m.quad([-w/2-.12,e,face+.121],[w/2+.12,e,face+.121],crest,crest,vault,tint,1.32,1);
      m.detail = true;
      m.front(0,e+.12,face+.14,1.87,h.pitch*.62,slit,trim);
      if (i%3 || h.x<90) {
        m.box(0,e+.04,face+.22,w,.18,.21,wood,oak);
        m.box(0,e+h.pitch*.66,face+.23,.21,h.pitch*.28,.22,wood,oak);
        for (const side of [-1,1]) {
          m.beam([side*1.01,e+.14,face+.23],[side*1.01,top-h.pitch*1.14/r,face+.23],.19,wood,oak);
          m.beam([side*(r-.87),e+.18,face+.23],[side*1.04,e+h.pitch*.64,face+.23],.18,wood,oak);
        }
      }
      for (const side of [-1,1]) {
        m.beam([side*r,e,depth],[0,top,depth],.25,wood,beam);
        m.beam([side*(w/2-.11),2.71,face+.14],[side*(w/2-.11),e,face+.14],.23,wood,beam);
      }
      m.detail = false;
    }
  }
  m.place(x,z,yaw);
  m.box(0,e-.09,0,w+1.22,.34,d+1.2,wood,beam);
  for (const side of [-1,1]) {
    m.quad([side*r,e+.21,-depth],[side*r,e+.21,depth],[0,top,depth],[0,top,-depth],
      roof,shingle,depth/2.69,Math.hypot(r,h.pitch)/5.41);
    if ((i+side)%3 !== 0) {
      // Project a shuttered window through the shingled slope.
      const wall = side*r*.761, ridge = e+h.pitch*.708, sill = e+h.pitch*.238;
      const lintel = e+h.pitch*.543, peak: P = [wall,ridge,-.48];
      m.detail = true;
      m.quad([wall,sill,-1.44],[wall,sill,.48],[wall,lintel,.48],[wall,lintel,-1.44],
        panel+(i+2)%5,tint);
      m.quad([wall,lintel,-1.44],[wall,lintel,.48],peak,peak,wood,oak);
      for (const j of [-1,1]) {
        const v = -.48 + j*.96;
        const rear: P = [side*r*.42,lintel,v];
        m.quad([wall,sill,v],[wall,lintel,v],rear,rear,wood,oak);
        const z = v+.17*j;
        m.quad([side*r*.81,lintel,z],[side*r*.236,lintel,z],
          [side*r*.236,ridge,-.48],[side*r*.81,ridge,-.48],roof,shingle,.61,.32);
      }
      m.detail = false;
    }
  }
  m.beam([0,top,-depth],[0,top,depth],.32,roof,shingle);
  if (i%4===3 || h.x<90) {
    m.detail = true;
    for (const side of [-1,1]) {
      // Carved end caps on the exposed ridge, set below the flue.
      m.box(0,top-.14,side*(depth-.21),.38,.53,.38,wood,oak);
      m.taper(0,top+.38,side*(depth-.21),.41,.39,.42,.09,.08,brass,trim);
    }
    m.detail = false;
  }
  const flueX = r*.53, flueZ = depth*.46;
  m.box(flueX,top-h.pitch*.68,flueZ,.95,h.pitch*.68+.75,1.09,stone,0x9e8476);
  m.detail = true;
  m.box(flueX,top+.68,flueZ,1.21,.28,1.34,limestone,trim);
  m.box(flueX,top+.94,flueZ,.78,.12,.94,black,0x44352f);
  if (i%3===0) {
    m.quad([-3.21,3.24,d/2],[3.21,3.24,d/2],[3.21,2.41,d/2+1.34],[-3.21,2.41,d/2+1.34],
      canvas,i%2 ? 0x9c4a31 : 0x395855);
    m.beam([-3.36,2.42,d/2+1.34],[3.36,2.42,d/2+1.34],.095);
  }
  m.detail = false;
}

// A copper crown over a four-sided dial. The central platform is left
// clear for the enemy on the roof, as are all three industrial landmarks.
export function belfry(m: Mason) {
  const p = sites[0], high = p.y - town.y;
  m.place(p.x,p.z);
  m.taper(0,-.2,0,14.1,5.4,14.1,12.27,12.27,vault,trim);
  m.box(0,5.2,0,11.7,27.9,11.7,stone,0xc2b6a7);
  for (const level of [5.2,14.2,21.47,32.87]) {
    m.taper(0,level,0,12.13,.62,12.13,13.24,13.24,limestone,trim);
    m.box(0,level+.6,0,13.42,.29,13.42,black,trim);
  }
  for (let j = 0; j < 4; j++) {
    m.place(p.x,p.z,j*PI/2);
    m.front(0,.08,7.08,5.68,5.43,gate);
    for (const s of [-1,1]) {
      m.front(2.47*s,6.12,5.88,3.85,7.87,lancet,trim);
      m.front(3.41*s,15.15,5.88,3.44,6.32,slit);
      m.box(4.9*s,5.55,5.99,.64,16,.69,limestone,trim);
      m.box(5.17*s,22.36,5.99,.65,10.57,.71,limestone,trim);
      m.box(5.17*s,32.38,6.18,1.19,.6,1.35,brass,trim);
    }
    m.front(0,15.4,5.94,4.6,5.72,seal);
    m.front(0,22.95,6.01,9.16,9.16,clock);
    m.detail = true;
    // Cast brass bezel over the face, backed by stone and a stepped rim.
    const dial = (k: number,r: number,z: number): P =>
      [r*Math.sin(TAU*k/40),27.53+r*Math.cos(TAU*k/40),z];
    for (let k=0; k<40; k++) {
      m.quad(dial(k,4.47,6.02),dial(k+1,4.47,6.02),dial(k+1,4.62,6.31),dial(k,4.62,6.31),brass);
      m.quad(dial(k,4.62,6.31),dial(k+1,4.62,6.31),dial(k+1,4.85,5.84),dial(k,4.85,5.84),black);
    }
    m.detail = false;
    m.box(0,37.42,5.35,10.59,.62,.84,wood,oak);
    m.box(0,34.71,5.93,10.59,.23,.29,brass);
    for (const s of [-1,1]) {
      m.box(s*1.65,33.74,5.64,.41,3.75,.55,wood,oak);
      m.beam([s*4.31,35.65,5.38],[s*3.03,37.58,5.38],.39,wood,oak);
    }
    m.drum(0,35.15,4.63,1.37,.89,.45,10,brass);
    m.drum(0,35.59,4.63,.89,.64,1.32,10,brass);
    m.drum(0,36.91,4.63,.65,.24,.74,10,black);
    m.drum(0,34.93,4.63,.3,.23,.41,8,brass);
    m.detail = true;
    for (const u of [-3.5,-1.73,0,1.73,3.5]) m.box(u,31.88,6.17,.27,.9,.79,black);
    m.detail = false;
    m.drum(5.71,33.66,5.71,1.26,1.02,4.62,8,stone,trim);
    m.drum(5.71,38.22,5.71,1.48,.15,4.95,8,verdigris);
    m.drum(5.71,43.15,5.71,.27,0,1.54,6,brass);
  }
  m.place(p.x,p.z);
  m.drum(0,33.68,0,1.71,1.38,4.58,10,wood,oak);
  m.box(0,38.1,0,13.16,.62,13.16,brass,trim);
  m.taper(0,38.58,0,13.42,2.28,13.42,9.16,9.16,verdigris);
  m.taper(0,40.86,0,9.56,high-41.41,9.56,5.18,5.18,verdigris);
  m.box(0,high-.56,0,5.6,.56,5.6,brass,trim);
  for (const s of [-1,1]) for (const q of [-1,1]) {
    m.beam([4.78*s,40.87,4.78*q],[2.58*s,high-.48,2.58*q],.18,brass);
  }
}

export function foundry(m: Mason) {
  const p = sites[1], high = p.y - town.y;
  m.place(p.x,p.z);
  m.box(0,0,0,13.8,13.78,14.42,vault,0xb79f90);
  for (let i = 0; i < 4; i++) {
    m.place(p.x,p.z,i*PI/2);
    const f = i%2 ? 6.93 : 7.24;
    m.front(0,0,f,11.57,6.51,gate,trim,2);
    m.front(0,6.64,f,11.44,6.73,lancet,trim,3);
    for (const s of [-1,1]) m.taper(s*5.82,0,f,.95,13.99,1.76,.72,.88,stone,trim);
    m.drum(5.66,13.68,5.66,1.12,.83,12.41,8,stone,0xb6896f);
    for (const y of [18.22,22.21,25.55]) m.drum(5.66,y,5.66,1.17,1.2,.44,8,black);
  }
  m.place(p.x,p.z);
  m.taper(0,13.79,0,15.1,2.9,15.73,11.5,11.5,redTile);
  m.drum(0,16.68,0,5.95,5.95,3.44,16,black);
  for (let i = 0; i < 16; i++) {
    m.place(p.x,p.z,i*TAU/16+PI/16);
    m.front(0,16.79,5.88,2.29,3.06,panel);
  }
  m.place(p.x,p.z);
  m.drum(0,20.1,0,6.55,5.65,3.02,16,verdigris);
  m.drum(0,23.12,0,5.65,3.22,2.74,16,verdigris);
  m.drum(0,25.86,0,3.22,2.61,high-26.38,16,black);
  m.drum(0,high-.55,0,3.07,3.14,.55,16,brass);
}

export function mill(m: Mason) {
  const p = sites[2], high = p.y - town.y;
  m.place(p.x,p.z);
  m.drum(0,-.3,0,6.8,4.85,18.1,18,stone,trim);
  m.drum(0,12.14,0,6.07,7.03,.98,18,vault);
  m.drum(0,13.11,0,7.06,7.06,.51,18,wood,oak);
  m.drum(0,17.8,0,5.46,5.42,4.17,12,black);
  for (let i = 0; i < 12; i++) {
    m.place(p.x,p.z,i*TAU/12+PI/12);
    m.front(0,17.94,5.3,2.82,3.57,panel+(i%3));
    m.box(0,13.57,6.79,.21,1.22,.23,wood,oak);
    m.box(0,14.68,6.79,3.92,.21,.23,wood,oak);
    m.beam([0,9.41,5.49],[0,13.05,6.87],.37,wood,oak);
    m.front(0,4.23,6.24,2.47,5.73,slit,trim);
  }
  m.place(p.x,p.z);
  m.drum(0,21.97,0,6.17,3.92,2.71,12,slate);
  m.drum(0,24.68,0,3.94,2.57,high-25.19,12,slate);
  m.drum(0,high-.55,0,2.64,2.7,.55,12,brass);
}

export function sails(m: Mason) {
  m.box(0,-.61,0,1.33,1.22,2.84,black);
  for (let i = 0; i < 4; i++) {
    const angle = i*PI/2, c = Math.cos(angle), s = Math.sin(angle);
    const p = (x: number, y: number, z = 0): P => [x*c-y*s,x*s+y*c,z];
    m.beam(p(-.64,0),p(9.18,0),.38,wood,oak);
    m.quad(p(2.27,0),p(8.97,0),p(8.97,2.17,-.22),p(2.27,1.18,-.22),canvas,0xe9dbb5);
    m.beam(p(2.27,1.18,-.22),p(8.97,2.17,-.22),.15,wood,oak);
    for (let k = 0; k < 6; k++) m.beam(p(2.26+k*1.35,0),p(2.26+k*1.35,1.32+.197*k,-.28),.13,wood,oak);
  }
}

export function headframe(m: Mason) {
  const p = sites[3], high = p.y - town.y;
  m.place(p.x,p.z);
  for (const s of [-1,1]) for (const q of [-1,1]) {
    m.box(s*5.08,0,q*5.3,2.31,1.86,2.25,stone);
    m.beam([s*5.1,.85,q*5.31],[s*3.29,24.83,q*3.45],.78,wood,oak);
  }
  for (const h of [2,9,16]) {
    const w = 5.32 - h*.077;
    for (let i = 0; i < 4; i++) {
      m.place(p.x,p.z,i*PI/2);
      m.beam([-w,h,w],[w-.56,h+7,w-.56],.33,wood,oak);
      m.beam([w,h,w],[-w+.56,h+7,w-.56],.33,wood,oak);
      m.box(0,h,w,2*w+.73,.46,.53,wood,oak);
    }
  }
  m.place(p.x,p.z);
  // A cross-shaft above the cage, with a suspended ore bucket over the
  // eastern loading dock. Leave the top platform clear for the caster.
  m.box(0,19.62,0,.49,.48,8.61,black);
  for (const s of [-1,1]) {
    const rim = (i: number, r: number, z: number): P => {
      const angle = i*TAU/16;
      return [Math.sin(angle)*r,19.82+Math.cos(angle)*r,z*s];
    };
    for (let i = 0; i < 16; i++) {
      m.quad(rim(i,2.71,2.12),rim(i+1,2.71,2.12),rim(i+1,2.26,2.12),rim(i,2.26,2.12),brass);
      m.quad(rim(i,2.71,2.12),rim(i+1,2.71,2.12),rim(i+1,2.71,1.51),rim(i,2.71,1.51),black);
      if (i%4===0) m.beam(rim(i,2.44,2),rim(i,0,2),.21,wood,trim);
    }
    m.box(2.51,6.78,s*1.71,.094,13.32,.11,black);
    m.box(4.07,17.42,s*1.08,12.45,.47,.54,wood,oak);
    m.beam([3.04,22.76,s*1.04],[9.81,17.85,s*1.08],.17,black);
    m.beam([3.71,12.12,s*1.08],[8.2,17.47,s*1.08],.43,wood,oak);
    m.box(9.49,11.18,s*1.01,.087,6.48,.11,black);
  }
  m.box(9.51,17.28,0,.8,.77,3.11,black);
  m.taper(9.49,9.29,0,1.51,2,1.55,2.57,2.64,wood,oak);
  m.box(9.49,11.19,0,2.69,.23,2.78,black);
  m.box(0,1.36,0,5.27,.62,5.12,black);
  for (const s of [-1,1]) {
    for (const q of [-1,1]) m.box(s*2.33,1.94,q*2.34,.39,5.19,.39,wood);
    m.box(0,3.36,s*2.31,5.24,.3,.39,wood);
    m.box(s*2.31,3.36,0,.39,.3,5.24,wood);
  }
  m.box(0,7.11,0,5.27,.39,5.12,wood,oak);
  m.drum(0,6.18,0,.34,.36,.81,6,lamp);
  m.box(0,22.82,0,11.32,.79,11.41,wood,oak);
  m.box(0,23.61,0,8.33,3.08,8.33,wood,oak);
  for (let j = 0; j < 4; j++) {
    m.place(p.x,p.z,j*PI/2);
    m.front(0,23.63,4.18,8.31,2.96,panel+7,trim,3);
  }
  m.taper(0,26.69,0,10.3,high-26.69,10.3,5.64,5.64,slate);
}
