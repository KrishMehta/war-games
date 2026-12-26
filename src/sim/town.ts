import { clamp, mix, type Point } from './course';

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
const steps = [0];
for (let i = 1; i < route.length; i++) {
  steps.push(steps[i - 1] + Math.hypot(route[i][0] - route[i - 1][0], route[i][1] - route[i - 1][1]));
}
export const roadLength = steps[steps.length - 1];

// Arc-length stations along the paving. The road mesh and every evacuee
// follow the same curved centreline, even when the frame rate changes.
export function escape(u: number): Point {
  const at = clamp(u) * roadLength;
  let i = 1;
  while (i < steps.length - 1 && steps[i] < at) i++;
  const t = (at - steps[i - 1]) / (steps[i] - steps[i - 1]);
  const axis = (k: 0 | 1) => {
    const a = route[Math.max(0, i - 2)][k], b = route[i - 1][k], c = route[i][k];
    const d = route[Math.min(route.length - 1, i + 1)][k];
    return mix(b, c, t*t*(3-2*t)) + .5*t*(1-t)*((1-t)*(c-a) - t*(d-b));
  };
  return { x: axis(0), y: town.y, z: axis(1) };
}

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

const west = -44, north = -304, width = 315, height = 187;
let survey: Float32Array | undefined;

// The physical survey uses one-metre cells. It is generated from the same
// footprints and heights as the artwork and can run without a WebGL context.
function buildSurvey() {
  const grid = new Float32Array(width * height).fill(-Infinity);
  const tile = (x: number, z: number, y: number) => {
    const i = (z - north) * width + x - west;
    grid[i] = Math.max(grid[i], y);
  };
  for (const outline of terraces) {
    const minX = Math.min(...outline.map(p => p[0])) - 19, maxX = Math.max(...outline.map(p => p[0])) + 19;
    const minZ = Math.min(...outline.map(p => p[1])) - 19, maxZ = Math.max(...outline.map(p => p[1])) + 19;
    for (let z = minZ; z <= maxZ; z++) for (let x = minX; x <= maxX; x++) {
      let distance = Infinity, inside = false;
      for (let i = 0; i < outline.length; i++) {
        const [a, b] = outline[i], [c, d] = outline[(i + 1) % outline.length];
        const dx = c - a, dz = d - b;
        const t = clamp(((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz));
        const sq = (x - a - t * dx) ** 2 + (z - b - t * dz) ** 2;
        distance = Math.min(distance, sq);
        if ((b > z) !== (d > z) && x < a + (z - b) * dx / dz) inside = !inside;
      }
      if (inside || distance < 1) tile(x, z, town.y + (distance <= 1.1 ? 1.12 : 0));
      else if (distance < 18 * 18) tile(x, z, town.y - 6 - (Math.sqrt(distance) - 1) * 4.1);
    }
  }
  const block = (cx: number, cz: number, w: number, d: number, y: number) => {
    for (let z = cz - d; z <= cz + d; z++) for (let x = cx - w; x <= cx + w; x++) tile(x, z, y);
  };
  for (const h of houses) {
    const a = Math.cos(h.yaw), b = Math.sin(h.yaw);
    for (let z = -9; z <= 9; z++) for (let x = -9; x <= 9; x++) {
      const u = Math.abs(x * a - z * b), v = Math.abs(z * a + x * b);
      if (u <= h.width / 2 + .91 && v <= h.depth / 2 + .91) {
        tile(h.x + x, h.z + z, town.y + h.eaves + h.pitch * Math.max(0, 1 - 2 * u / (h.width + 1.4)));
      }
    }
  }
  for (const p of sites) block(p.x, p.z, 7, 7, p.y);
  for (let z = -216; z <= -206; z++) for (let x = 54; x <= 92; x++) grid[(z - north) * width + x - west] = town.y;
  block(73, -217, 19, 0, town.y + 1.43);
  block(73, -205, 19, 0, town.y + 1.43);
  for (let x = -17; x <= 18; x++) for (let z = -250; z <= -177; z++) {
    const d = Math.hypot((x - 2) * 1.53, (z + 213) * .97);
    if (d < 35) tile(x, z, town.y + Math.max(12, 42 - .81 * d));
  }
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
