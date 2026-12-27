import * as T from 'three';

import { mix, PI, TAU, type Point } from '../sim/course';
import { type Ground } from '../sim/land';
import { belfries, forts, headquarters } from '../sim/posts';
import { noise } from '../sim/rock';
import { alpineLake } from '../world/lake';
import type { Air } from './air';
import { handcart, landingSquare } from './fort-yard';
import { facade, Lodge } from './keep-masonry';
import { rockMaterial } from './keep-rock';
import { random, type XYZ } from './kit';
import type { Stage } from './stage';
import { Wards } from './wards';

const rock = 0, pale = 1, lamp = 2, slit = 3, glass = 4, slate = 5, door = 6, paving = 8;
const black = 9, gold = 10, studs = 13, arch = 14, pennant = 18;

// Barracks, gate towers and the officers' hall are built around a square
// for the landing dragons. At Athebyne even the torches have been taken.
export function garrison(occupied: boolean) {
  const l = new Lodge();
  const pane = occupied ? lamp : slit;
  const gain = occupied ? 1.22 : 0.76;
  const box = (x: number, y: number, z: number, w: number, h: number, d: number, tile = rock, brightness = 0.9) =>
    l.block(0, z, y, w, h, d, tile, brightness, x);
  const hang = (x: number, y: number, z: number, width: number) => {
    box(x, y + 8, z, width + .68, .14, .19, gold);
    const edge = (u: number, v: number): XYZ => [
      x + (u - .5) * width, y + 8*v + (1-v) * 1.4 * Math.abs(u-.5), z + .12 * Math.cos(u*21)
    ];
    for (let i = 0; i < 14; i++) {
      const a = i/14, b = (i+1)/14;
      l.face(edge(a,0), edge(b,0), edge(b,1), edge(a,1), pennant, 1, 1/14, 1, a);
    }
  };
  box(0, -12, 0, 79, 11.8, 63, rock);
  box(0, -0.2, 0, 78.8, 0.2, 62.9, paving);
  landingSquare(l);
  for (const side of [-1, 1]) {
    const x = side * 33, z = side * 26;
    box(x, 0, 0, 3.4, 8.7, 53);
    box(x, 8.2, 0, 4.1, 0.68, 53, pale);
    box(x + side * 1.6, 8.8, 0, 0.88, 1.08, 53);
    box(x - side * 0.62, 8.83, 0, 2.56, 0.13, 52, paving);
    for (let i = -8; i <= 8; i++) {
      box(x + side * 1.64, 9.79, 2.76 * i, 1, 1.14, 1.42);
      box(x + side * 1.64, 10.91, 2.76 * i, 1.16, 0.18, 1.63, pale);
      if (!(i%3)) box(x + side * 1.62, -3, 2.76 * i, 2.3, 11.2, 2.3, rock);
    }
    for (let i = -11; i <= 11; i++) {
      if (z > 0 && Math.abs(i) < 2) continue;
      box(i * 2.82, -2.2, z, 2.82, 4.2, 3.52, rock, 0.71);
      box(i * 2.82, 2, z, 2.82, 6.38, 3.52, i%2 ? slit : rock, 0.85);
      box(i * 2.82, 8.38, z, 2.85, 0.64, 4.31, pale);
      box(i * 2.82, 9.02, z + 1.58 * side, 2.87, 0.83, 0.84);
      box(i * 2.82, 9.85, z + 1.58 * side, 1.3, 1.1, 0.84);
      box(i * 2.82, 10.95, z + 1.58 * side, 1.55, 0.17, 1.03, pale);
    }
    box(side * 4.86, 0, 26, 1.5, 10, 5, rock);
    for (let j = 0; j < 8; j++) {
      const a = j * PI / 16;
      box(side * (4.11 * Math.cos(a)), 5.11 + 3.86 * Math.sin(a), 26, 0.79, 4.65 - 3.77 * Math.sin(a), 5.6, pale);
    }
    if (occupied) box(side * 2.28, 0, 26, 4.27, 6.71, 0.3, door, 0.74);
    if (!occupied) {
      // The gates hang open on the abandoned post.
      box(side * 4.18, 0, 30, 0.36, 6.71, 4.24, studs, 0.57);
      for (const y of [0.45,3.12,6.17]) {
        box(side * 4.18, y, 30, 0.48, 0.23, 4.31, black);
        box(side * 4.18, y-0.1, 28, 0.6, 0.5, 0.5, gold);
      }
    }
    // Covered wall walk and the two stable yards.
    box(side * 25.6, 0, 7, 9, 6.3, 24.2, rock);
    for (let i = 0; i < 5; i++) {
      l.block(-side * PI / 2, -21.08, 0.11, 4.17, 5.21, 0.23, arch, gain, side * (i * 4.62 - 2.3));
      box(side * 20.94, 0, i * 4.62, 0.5, 6.65, 0.59, pale);
    }
    for (const u of [-1, 1]) {
      const xx = side * 25.6 + 5.31 * u;
      l.face([xx,6.3,-6],[xx,6.3,20],[side*25.6,10.34,19],[side*25.6,10.34,-5],slate,1,5,2);
    }
    box(side * 25.6, 10.28, 7, 0.36, 0.26, 24, gold);
    box(side * 20.47, 6.04, 7, 0.53, 0.36, 26, studs);
    for (let i = -2; i <= 2; i++) {
      const z = 7 + i * 4.85;
      box(side * 20.51, 5.69, z, 0.89, 0.56, 0.37, studs);
      box(side * 20.35, 5.54, z, 0.72, 0.16, 0.49, gold);
    }
    for (let k = 0; k < 9; k++) {
      box(side * 14, k * 0.32, -3 - k * 0.52, 4.66, 0.34, 0.6, pale);
    }
  }
  if (!occupied) {
    // An empty signal pole, ammunition chests, a handcart and cold hearths.
    for (const x of [-17, 17]) {
      l.drum(x, 13, 10, 0, 0.83, 2.37, 1.92, pale);
      l.drum(x, 13, 10, 0.83, 0.16, 1.77, 1.81, gold, 0.71);
      l.drum(x, 13, 10, 0.99, 0.05, 1.59, 1.58, paving, 0.35);
      for (const angle of [0.5, 1.93]) {
        const s = Math.sin(angle), c = Math.cos(angle);
        for (const shift of [-0.59, 0, 0.59]) {
          l.block(angle, x*s + 13*c, angle < 1 ? 1.04 : 1.27, 2.31, 0.23, 0.34,
            studs, 0.56, x*c - 13*s + shift);
        }
      }
    }
    l.drum(15, -3, 7, 0, 18.6, 0.12, 0.08, gold);
    l.drum(15, -3, 7, 18.58, 0.85, 0.22, 0.021, gold);
    for (const side of [-1,1]) {
      box(15 + side * 3.22, 15.6, -3, 0.04, 2.34, 0.04, studs);
      l.drum(15 + side * 3.22, -3, 7, 15.3, 0.4, 0.08, 0.12, gold);
    }
    box(15, 17.9, -3, 6.8, 0.15, 0.15, gold);
    for (let i = 0; i < 6; i++) {
      box(-18.6 + Math.floor(i/3)*1.2, 0, 9 + (i%3)*1.58, 1.08, 0.97, 1.4, studs);
    }
    handcart(l);
  }
  box(0, 0, -15.5, 41, 3.11, 17, pale);
  box(0, 3.1, -15, 39.2, 11.78, 15, rock);
  for (let i = -4; i <= 4; i++) {
    const x = 4.23 * i;
    box(x, 3.1, -7.29, 3.82, 5.96, 0.52, i === 0 || Math.abs(i) === 3 ? door : pane, gain);
    box(x, 9.36, -7.29, 3.68, 5.25, 0.49, glass, gain);
    box(x + 2.07, 3.1, -7.11, 0.44, 11.78, 1.19, pale);
    box(x + 2.07, 4.72, -7.11, 0.6, 0.22, 1.32, gold);
    box(x + 2.07, 13.99, -7.11, 0.6, 0.31, 1.5, gold);
    box(x, 9.22, -6.94, 3.68, 0.31, 1.22, pale);
    box(x, 14.58, -6.94, 3.98, 0.32, 1.38, studs);
    box(x + 2.07, 3.09, -6.68, 0.92, 1.19, 1.54);
    box(x + 2.07, 8.21, -6.68, 0.83, 0.7, 1.56, pale);
    if (i === 0 || Math.abs(i) === 3) {
      // Projecting entrance arch, keystone and raised threshold.
      for (const side of [-1,1]) {
        box(x + side*1.52, 3.07, -6.85, 0.32, 4.19, 0.74, pale);
        box(x + side*1.52, 7.08, -6.85, 0.5, 0.29, 0.94, gold);
        for (let j = 0; j < 5; j++) {
          const u = j/5, v = u + 0.2;
          const a = x + side*1.57*(1-u), b = x + side*1.57*(1-v);
          const h = (t: number) => 7.32 + 1.45*Math.sqrt(t);
          l.face([a,h(u),-6.5], [b,h(v),-6.5], [b,h(v)+.29,-6.5], [a,h(u)+.29,-6.5], pale, 1.26, .13, .2);
        }
      }
      box(x, 8.36, -6.69, 0.49, 0.84, 0.59, pale);
    }
    if (i === 0) for (let k = 0; k < 7; k++) {
      box(0, k * 0.44, -3.96 - k * 0.49, 5.89, 0.46, 0.57, pale);
    }
  }
  box(0, 14.88, -15, 40.4, 0.49, 16.21, pale);
  box(0, 8.97, -7.25, 39.2, 0.39, 1.34, pale);
  for (const k of [-1,1]) {
    const z = -15 + k*8.67;
    l.face([-20.77,15.31,z],[20.77,15.31,z],[16.4,23,-15],[-16.4,23,-15],slate,1,9,4);
    l.face([k*20.77,15.31,-23.67],[k*20.77,15.31,-6.33],[k*16.4,23,-15],[k*16.4,23,-15],slate,1,3,4);
    if (occupied) hang(8.2 * k, 5.74, -5.96, 2.67);
  }
  box(0, 22.91, -15, 33.3, 0.29, 0.33, gold);
  // Five small gables above the empty window gallery.
  for (let j = -2; j <= 2; j++) {
    const x = j * 7.39;
    box(x, 16.04, -10.09, 2.74, 2.73, 3.52, j ? pane : 12, gain);
    box(x, 15.99, -8.5, 3.08, 0.21, 0.84, pale);
    l.face([x-1.36,18.74,-8.34],[x+1.36,18.74,-8.34],[x,20.66,-8.34],[x,20.66,-8.34],rock,1,0.5,0.37);
    for (const side of [-1,1]) {
      const edge = x + side * 1.68;
      l.face([edge,18.58,-8],[edge,18.58,-13.62],[x,20.7,-13.62],[x,20.7,-8],slate,1,1.35,0.82);
      l.face([edge,18.58,-7.98],[edge,18.81,-7.98],[x,20.92,-7.98],[x,20.7,-7.98],gold);
    }
    box(x, 20.66, -10.83, 0.21, 0.28, 5.7, gold);
  }
  for (const [x,z,h] of belfries) {
    const cap = h - 8.8, r = Math.abs(x) < 20 ? 4.5 : 5.43;
    const floors = Math.max(1, Math.round((cap - 2.4)/5.9));
    const story = (cap - 2.4) / floors;
    l.drum(x,z,12,-9,9.69,r+.25,r,rock,0.78);
    for (let i = 0; i < floors; i++) {
      const y = 0.67 + story*i;
      l.drum(x,z,12,y,story,r-.32,r-.32,slit,0.91);
      l.drum(x,z,12,y,0.45,r+.15,r+.15,pale);
      l.drum(x,z,12,y+.45,0.24,r+.15,r-.32,pale);
    }
    for (let i = 0; i < 12; i++) {
      const a = i * PI / 6, s = Math.sin(a), c = Math.cos(a);
      const centre = s*x + c*z, side = c*x - s*z;
      l.block(a,centre + r - .34,0.23,0.57,cap-1.84,0.82,pale,0.91,side);
      l.block(a,centre + r + .19,cap-2.64,0.82,1.25,1.17,pale,1,side);
      l.block(a,centre + r + .68,cap-1.28,0.37,4.21,0.65,rock,1,side);
      l.block(a,centre + r + .68,cap+2.5,0.59,0.35,0.86,gold,0.84,side);
    }
    l.drum(x,z,12,cap-1.88,0.55,r-.1,r+.82,pale,1.2);
    l.drum(x,z,12,cap-1.33,4.18,r+.75,r+.68,pane,gain);
    l.drum(x,z,12,cap+2.85,0.46,r+.87,r+1.03,pale);
    l.drum(x,z,12,cap+3.3,0.26,r+1.16,r+1.27,studs);
    l.drum(x,z,12,cap+3.56,1.32,r+1.28,r-1.18,slate,1.04);
    l.drum(x,z,12,cap+4.88,0.21,r-1.06,r-1.14,gold);
    l.drum(x,z,12,cap+5.08,3.82,r-1.1,0.32,slate,1);
    l.drum(x,z,7,h-.04,0.32,.53,.42,gold);
    if (occupied) {
      l.drum(x,z,10,h+.21,0.54,.47,1.18,studs);
      l.drum(x,z,10,h+.75,0.22,1.22,1.19,gold);
      for (let i = 0; i < 8; i++) {
        const a = i * PI/4;
        l.drum(x + Math.cos(a),z + Math.sin(a),5,h+.83,.68,.115,.057,studs);
      }
    } else l.drum(x,z,7,h+.24,1.06,.24,.045,gold);
    if (occupied && z > 0) hang(x, 2, z+r+0.79, 3.12);
  }
  return l.finish().geometry;
}

function fortSlope(p: Point, ground: Ground) {
  const geo = new T.BufferGeometry();
  const points: number[] = [], faces: number[] = [], light: number[] = [];
  const rand = random(781), n = 148;
  const rings = 24;
  for (let j = 0; j <= rings; j++) for (let i = 0; i < n; i++) {
    const a = i * TAU / n, r = j / rings;
    const s = Math.sin(a), c = Math.cos(a);
    const w = 1 / Math.max(Math.abs(s)/39.4, Math.abs(c)/31.52);
    const fringe = Math.min(1, r * 9);
    const veins = noise(16*s + r*6, 16*c + r*3.2);
    const shelf = Math.tanh(2.23*Math.sin(a*8 + r*62 + veins*2.1));
    const crack = (Math.sin(a*21+r) + Math.sin(a*47-r*2) + (rand()-.5) + (veins-.5)*4.9 + shelf*.91)*fringe;
    const width = w + r * 8;
    const x = s * (width + crack);
    const z = c * (width + crack);
    const depth = Math.min(-12, ground.base(p.x+x, p.z+z) - p.y - 33);
    const y = mix(-0.1,depth,r)
      + (rand()-0.5)*2.4*Math.min(1,r*6);
    points.push(x, y, z);
    light.push((0.42 + 0.2 * rand() + 0.18 * shelf + 0.34 * veins + 0.24 * (1-r)) * (0.58+fringe*.42));
    if (j < rings) {
      const k = j*n+i, m = j*n+(i+1)%n;
      faces.push(k,m,k+n,m,m+n,k+n);
    }
  }
  geo.setAttribute('position',new T.Float32BufferAttribute(points,3));
  geo.setAttribute('light',new T.Float32BufferAttribute(light,1));
  geo.setIndex(faces);
  geo.computeVertexNormals();
  return geo;
}

export class Forts {
  readonly root = new T.Group();
  private curtain;
  private clock = { value: 0 };

  constructor(stage: Stage, land: Ground) {
    const atlas = stage.world.castle.children[0] as T.Mesh<T.BufferGeometry,T.ShaderMaterial>;
    const bed = rockMaterial(stage.kit.mat.strata, this.clock);
    bed.uniforms.night = stage.world.night;
    bed.side = T.DoubleSide;
    this.curtain = new Wards(stage.world.flow);
    this.root.add(alpineLake(stage.scene, land), this.curtain.root);
    for (const p of forts) {
      const geometry = garrison(p === headquarters);
      const stone = facade(atlas.material.uniforms.stonework.value, stage.world.flow, geometry, true);
      stone.uniforms.night = stage.world.night;
      stone.uniforms.weatherTime = this.clock;
      const g = new T.Mesh(geometry, stone);
      const slope = new T.Mesh(fortSlope(p,land),bed);
      g.position.copy(p);
      slope.position.copy(p);
      this.root.add(slope,g);
    }
    stage.scene.add(this.root);
  }

  update(t: number, camera: T.PerspectiveCamera, air: Air, night: boolean, rider: Point, reduced: boolean, quality: number) {
    this.curtain.update(t, camera.position, rider, night, reduced, quality);
    this.clock.value = t;
    const p = headquarters;
    if (camera.position.distanceTo(p)>610) return;
    for (const [i,[x,z,h]] of belfries.entries()) {
      const u = p.x + x, y = p.y + h + 2.16, v = p.z+z;
      air.flame.put(u, y, v, 4.3, 5.8, .95, 12*i, 1,0.68,0.24);
      air.motes.put(u, y, v, 18, 18, .42, 3*i, 1,.38,.076);
      air.plume.put(u+1.64, y+6, v+1.4, 6, 16, .53, 3*i, .22,.18,.14);
    }
  }
}
