import { clamp, mix, TAU, type Point } from './course';

export const town: Point = { x: 124, y: -72, z: -203 };
export const mine: Point = { x: 20, y: -72, z: -211 };
export const clockTower: Point = { x: 128, y: -24, z: -188 };
export const sites: Point[] = [
  clockTower,
  { x: 179, y: -41, z: -253 },
  { x: 194, y: -43, z: -161 },
  { x: 59, y: -43, z: -231 }
];

export type Plan = [number, number];
export const terraces: Plan[][] = [
  [[90,-215],[93,-232],[104,-245],[113,-260],[132,-267],[151,-274],[184,-274],[198,-268],
    [221,-258],[234,-243],[235,-222],[242,-208],[237,-188],[231,-168],[214,-158],[200,-147],
    [173,-146],[161,-150],[142,-149],[121,-157],[110,-169],[103,-185],[92,-195],[90,-206]],
  [[-17,-214],[-15,-238],[0,-254],[20,-257],[36,-248],[60,-246],[71,-236],[69,-221],
    [56,-214],[56,-203],[59,-193],[57,-180],[39,-170],[10,-175],[-7,-188]]
];

const route: Plan[] = [[213,-230],[204,-224],[188,-218],[178,-210],[168,-204],[155,-202],
  [143,-204],[127,-209],[110,-211],[90,-211],[55,-211],[39,-211],[20,-211]];

// Sample the bends once, then travel by arc length. Short and long spans
// meet on the town square and should never change a runner's stride.
const stations = [{ x: route[0][0], z: route[0][1], s: 0 }];
for (let i = 1; i < route.length; i++) {
  for (let k = 1; k <= 12; k++) {
    const t = k / 12;
    const axis = (j: 0 | 1) => {
      const a = route[Math.max(0, i - 2)][j], b = route[i - 1][j], c = route[i][j];
      const d = route[Math.min(route.length - 1, i + 1)][j];
      return mix(b, c, t*t*(3-2*t)) + .5*t*(1-t)*((1-t)*(c-a) - t*(d-b));
    };
    const x = axis(0), z = axis(1), p = stations[stations.length - 1];
    stations.push({ x, z, s: p.s + Math.hypot(x - p.x, z - p.z) });
  }
}
export const roadLength = stations[stations.length - 1].s;

export function escape(u: number): Point {
  const at = clamp(u) * roadLength;
  let lo = 0, hi = stations.length - 1;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (stations[m].s < at) lo = m;
    else hi = m;
  }
  const a = stations[lo], b = stations[hi], f = (at - a.s) / (b.s - a.s);
  return { x: mix(a.x, b.x, f), y: town.y, z: mix(a.z, b.z, f) };
}

export const streetlights: Plan[] = [];
for (let i = 0; i <= 13; i++) {
  const u = i/13, p = escape(u);
  const a = escape(u-.01), b = escape(u+.01);
  const dx = b.x-a.x, dz = b.z-a.z, l = Math.hypot(dx,dz);
  for (const s of [-1,1]) {
    if (i%3 !== 0 && i<9 && (s>0)===!!(i%2)) continue;
    streetlights.push([p.x + s*dz*5.1/l, p.z - s*dx*5.1/l]);
  }
}

export const carts: Plan[] = [[27,-206.88],[31,-215.12]];
export const timbers = [[55,-221,.19],[22,-224,Math.PI/2],[22,-198,Math.PI/2],[37,-181,-.07]];
export const stalls = [
  [126,-219,.08,0x9e4134], [133,-219,-.11,0x455450], [126,-199,Math.PI,0x536475],
  [213,-222,Math.PI-.16,0x415e58], [184,-209,Math.PI-.17,0xb48643]
];

export type House = {
  x: number; z: number; width: number; depth: number; eaves: number; pitch: number; yaw: number;
};

const lots: [number, number, number, number][] = [
  [127,-257,10,9],[140,-261,10,9],[153,-263,10,11],[165,-261,8,9],[195,-259,11,10],[207,-255,8,9],
  [115,-247,9,12],[128,-243,11,10],[142,-246,10,10],[155,-246,10,11],[165,-246,7,10],
  [195,-244,11,10],[209,-241,10,9],[221,-244,8,10],
  [103,-231,8,11],[115,-233,9,10],[129,-230,11,10],[142,-232,9,10],[155,-232,10,10],
  [167,-232,9,10],[180,-234,10,11],[194,-232,10,8],[224,-231,9,11],
  [104,-220,9,7],[116,-221,9,8],[143,-219,11,9],[156,-217,10,10],[168,-218,9,10],
  [103,-199,9,9],[115,-198,9,10],[144,-192,10,9],[158,-190,10,9],[171,-193,10,10],
  [184,-198,9,11],[198,-205,11,11],[211,-212,9,11],[225,-216,10,11],
  [115,-183,9,12],[145,-178,10,10],[158,-177,11,10],[172,-180,10,10],
  [186,-183,9,11],[201,-190,10,11],[215,-197,10,10],[229,-201,10,10],
  [119,-169,8,8],[130,-171,10,12],[143,-165,10,10],[157,-162,10,12],[172,-166,10,10],
  [208,-176,9,12],[222,-181,10,10],[179,-154,9,7],[211,-164,9,7],
  [28,-237,9,10],[41,-236,10,11],[33,-223,10,9],[46,-223,8,9],
  [30,-198,10,9],[46,-197,12,10],[31,-184,10,10],[45,-184,10,9]
];

export const houses: House[] = lots.map(([x, z, width, depth], i) => {
  const turn = i % 5 === 3 || i % 7 === 1;
  return {
    x, z, width: turn ? depth : width, depth: turn ? width : depth,
    eaves: 5.8 + 2.67 * ((i * 7 + (i % 4)) % 3), pitch: 3.79 + (i * 19 % 8) * .41,
    yaw: (turn ? Math.PI / 2 : 0) + .086 * Math.sin(i * 18.7) + (i % 2) * Math.PI
  };
});

export const mineRidge: Plan[] = [[-15,-225],[-9,-241],[1,-248],[13,-247],[19,-234],
  [17,-216],[17,-206],[19,-189],[11,-180],[-2,-191],[-13,-202]];

// Heights in the settlement plans are relative to the paving. The tunnel
// starts under the eastern edge of the rock, between the two parallel cuts.
type Rock = [number, number, number];
export function ridgeWall() {
  const wall: Rock[][] = [];
  for (let i = 0; i < mineRidge.length; i++) {
    const [x,z] = mineRidge[i], [u,v] = mineRidge[(i+1) % mineRidge.length];
    const n = i === 5 ? 1 : Math.ceil(Math.hypot(x-u, z-v) / 2.88);
    for (let j = 0; j < n; j++) {
      const rimX = mix(x,u,j/n), rimZ = mix(z,v,j/n);
      const column: Rock[] = [[rimX,-.21,rimZ],[rimX,10.13,rimZ]];
      for (let k = 1; k <= 12; k++) {
        const t = k/12, r = 1 - t**1.54;
        const cut = Math.sin(.39*rimZ + .62*rimX + .53*k) * Math.sin(t*Math.PI);
        const a = mix(-1,rimX,r) + 1.34*cut;
        const b = mix(-214,rimZ,1-t**2.6) + cut;
        const peak = 27 + 15*Math.exp(-.004*(b+225)**2) + 8*Math.exp(-.008*(b+196)**2);
        const seam = 2.12*Math.cos(b*.68+a*.21) + 1.68*Math.sin(a*.9-b*.47);
        column.push([a, mix(10.18,peak+seam,t) + 1.98*cut, b]);
      }
      wall.push(column);
    }
  }
  return wall;
}

// Smaller crags step down to the river and carry shelves of pines.
// Each tuple gives the centre, radii of the base and crown elevation.
export const spurs: [number, number, number, number, number][] = [
  [-18,-213,17,25,-13],[-7,-254,22,15,-27],[17,-259,17,17,-7],
  [59,-248,16,14,-18],[38,-169,21,17,-13],[12,-169,16,16,-26],
  [109,-259,19,17,-14],[145,-279,23,16,-21],[160,-278,15,14,-8],
  [212,-262,20,17,-18],[237,-239,19,21,-11],[244,-213,19,24,-28],
  [240,-185,18,22,-17],[218,-154,25,17,-34],[194,-146,17,17,-11],
  [148,-144,23,18,-9],[132,-149,18,19,-15],[104,-168,14,18,-27],
  [92,-192,14,13,-14]
];

export function ledges() {
  return spurs.map(([x,z,w,d,h]) => {
    const wall = Array.from({ length: 14 }, (_,i) => {
      const a = TAU*(i+.22*Math.sin(z+i))/14;
      const spur = 1+.105*Math.sin(x+3*a)+.066*Math.cos(z+5*a);
      const rows: Rock[] = [[x,h+.51,z]];
      for (const r of [.32,.46,.52,.67,.75,.91,1,1.18]) {
        const split = Math.cos(x+.33*z+i*2.39+33*r);
        const offset = r*spur*(1+.037*split);
        const crest = h - Math.max(0,r*r-.16)*121;
        const y = r>1 ? -224 : crest + split*(r<.4 ? .81 : 3.14);
        rows.push([x+w*Math.cos(a)*offset, y, z+d*Math.sin(a)*offset]);
      }
      return rows;
    });
    const pines = Array.from({ length: 5 }, (_,i) => {
      const a = x+TAU*i*.2, r = .16+.106*Math.sin(z+i*3.57);
      return { x:x+r*w*Math.sin(a), y:h-.38, z:z+r*d*Math.cos(a), height:7.15+3.31*Math.sin(i*2.68+x) };
    });
    return { wall, pines };
  });
}

const west = -44, north = -304, width = 320, height = 192;
let survey: Float32Array | undefined;

// Rasterize onto one-metre cells once. Both camera sweeps and line-of-sight
// tests can then use constant-time lookups without any WebGL dependency.
function buildSurvey() {
  const grid = new Float32Array(width * height).fill(-Infinity);
  const tile = (x: number, z: number, y: number) => {
    const i = (z - north) * width + x - west;
    grid[i] = Math.max(grid[i], town.y + y);
  };
  const triangle = ([x,y,z]: Rock, b: Rock, c: Rock) => {
    const dx = b[0]-x, dz = b[2]-z, ex = c[0]-x, ez = c[2]-z;
    const det = dx*ez - dz*ex;
    if (Math.abs(det) < 1e-6) return;
    const left = Math.ceil(Math.min(x,b[0],c[0])), right = Math.floor(Math.max(x,b[0],c[0]));
    const low = Math.ceil(Math.min(z,b[2],c[2])), high = Math.floor(Math.max(z,b[2],c[2]));
    for (let j = low; j <= high; j++) for (let i = left; i <= right; i++) {
      const u = ((i-x)*ez - (j-z)*ex) / det, v = ((j-z)*dx - (i-x)*dz) / det;
      if (u>=-.0001 && v>=-.0001 && u+v<=1.0001) tile(i,j,y + u*(b[1]-y) + v*(c[1]-y));
    }
  };
  for (const outline of terraces) {
    const centre: Rock = outline === terraces[0] ? [168,0,-207] : [22,0,-212];
    for (let i = 0; i < outline.length; i++) {
      const [a,b] = outline[i], [c,d] = outline[(i+1) % outline.length];
      triangle([a,0,b],[c,0,d],centre);
      const dx = c-a, dz = d-b, dd = dx*dx+dz*dz;
      for (let z = Math.min(b,d)-18; z <= Math.max(b,d)+18; z++) {
        for (let x = Math.min(a,c)-18; x <= Math.max(a,c)+18; x++) {
          const t = clamp(((x-a)*dx + (z-b)*dz) / dd);
          const sq = (x-a-t*dx)**2 + (z-b-t*dz)**2;
          if (sq < 1.1) tile(x,z,1.1);
          else if (sq < 18*18) tile(x,z,-6-(Math.sqrt(sq)-1)*4.1);
        }
      }
    }
  }
  const surveyWall = (wall: Rock[][]) => wall.forEach((a,i) => {
    const b = wall[(i+1) % wall.length];
    for (let j = 1; j < a.length; j++) {
      triangle(a[j-1],b[j-1],b[j]);
      triangle(a[j-1],b[j],a[j]);
    }
  });
  surveyWall(ridgeWall());
  for (const { wall, pines } of ledges()) {
    surveyWall(wall);
    for (const p of pines) tile(Math.round(p.x),Math.round(p.z),p.y+p.height);
  }
  for (const [i,h] of houses.entries()) {
    const a = Math.cos(h.yaw), b = Math.sin(h.yaw), r = h.width/2+.62, d = h.depth/2+.59;
    for (let z = -9; z <= 9; z++) for (let x = -9; x <= 9; x++) {
      const u = x*a - z*b, v = z*a + x*b;
      if (Math.abs(u) > r+.3 || Math.abs(v) > d+.3) continue;
      const flue = Math.abs(u-r*.53)<.85 && Math.abs(v-d*.46)<.85;
      const pitch = flue ? h.pitch+1.06 : .21 + (h.pitch-.21)*Math.max(0,1-Math.abs(u)/r);
      const dormer = (i+Math.sign(u))%3 ? h.pitch*(.708-.15*Math.abs(v+.48)) : 0;
      tile(h.x+x, h.z+z, h.eaves + Math.max(pitch,Math.abs(v+.48)<1.18 ? dormer : 0));
    }
  }
  // Compass points have different silhouettes. The clock and foundry have
  // four pinnacles, the mill also needs clearance for the revolving sails.
  sites.forEach((p,i) => {
    for (let x = -10; x <= 10; x++) for (let z = -9; z <= 9; z++) {
      const r = Math.max(Math.abs(x),Math.abs(z)), s = Math.min(Math.abs(x),Math.abs(z));
      const d = Math.hypot(x,z);
      let h = -Infinity;
      if (i === 0 && r <= 7) {
        h = r<=3 ? 48 : s>=5 ? 44 : r<5 ? 44 : 39;
      }
      if (i === 1 && r <= 7) {
        h = d<=3.4 ? 31 : s>=5 ? 26 : d<6.7 ? 31 - (d-3.4)*3 : 15;
      }
      if (i === 2) {
        if (d<=7.4) h = d<2.95 ? 29 : d<6.4 ? 29 - (d-2.95)*2.1 : 15;
        if (z===-7 || z===-8) h = Math.max(h,18.62 + Math.sqrt(Math.max(0,86-x*x)));
      }
      if (i === 3 && r<=6) h = r<=3 ? 29 : r<6 ? 27 : 23;
      if (i === 3 && x>6 && Math.abs(z)<=1.5) h = 21-(x-6)*.76;
      if (h>-Infinity) tile(p.x+x,p.z+z,h);
    }
  });
  for (let z = -217; z <= -205; z++) for (let x = 54; x <= 92; x++) {
    grid[(z-north)*width + x-west] = town.y + (Math.abs(z+211)===6 ? 1.43 : 0);
  }
  for (let z = -219; z <= -203; z++) for (let x = 16; x <= 19; x++) tile(x,z,15.9);
  for (const [x,z] of streetlights) tile(Math.round(x),Math.round(z),5.4);
  for (const [x,z] of carts) tile(x,Math.round(z),2.41);
  for (const [x,z] of stalls) for (let i=-2; i<=2; i++) tile(x+i,z,3.5);
  for (const [x,z,a] of timbers) for (let i=-2; i<=2; i++) {
    tile(Math.round(x+i*Math.cos(a)),Math.round(z-i*Math.sin(a)),2.07);
  }
  tile(133,-200,3.7);
  return grid;
}

export function townSurface(x: number, z: number, extra = 0) {
  const i = Math.round(x) - west, j = Math.round(z) - north;
  if (i < -extra || j < -extra || i >= width + extra || j >= height + extra) return -Infinity;
  const grid = survey ??= buildSurvey();
  if (!extra) return grid[j * width + i];
  const r = Math.ceil(extra);
  let y = -Infinity;
  for (let row = Math.max(0, j-r); row <= Math.min(height-1, j+r); row++) {
    for (let col = Math.max(0, i-r); col <= Math.min(width-1, i+r); col++) y = Math.max(y, grid[row * width + col]);
  }
  return y;
}
