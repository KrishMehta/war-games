import * as T from 'three';

import { ease, mix, PI, TAU, type Point } from '../sim/course';
import { type Ground } from '../sim/land';
import { belfries, forts, headquarters, lake, shore, wards } from '../sim/posts';
import { atmosphere, finish } from '../world/atmosphere';
import type { Air } from './air';
import { facade, Lodge } from './keep-masonry';
import { rockMaterial } from './keep-rock';
import { random } from './kit';
import type { Stage } from './stage';

const rock = 0, pale = 1, lamp = 2, slit = 3, glass = 4, slate = 5, door = 6, paving = 8;
const black = 9, gold = 10, studs = 13, arch = 14, pennant = 18;

// Barracks, gate towers and the officers' hall are built around a square
// for the landing dragons. At Athebyne even the torches have been taken.
function garrison(occupied: boolean) {
  const l = new Lodge();
  const pane = occupied ? lamp : slit;
  const gain = occupied ? 1.22 : 0.76;
  const box = (x: number, y: number, z: number, w: number, h: number, d: number, tile = rock, brightness = 0.9) =>
    l.block(0, z, y, w, h, d, tile, brightness, x);
  box(0, -12, 0, 79, 11.8, 63, rock);
  box(0, -0.2, 0, 76, 0.2, 61, paving);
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
      box(i * 2.82, -2.2, z, 2.83, 10.58, 3.52, i%2 ? slit : rock, 0.85);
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
    for (let k = 0; k < 9; k++) {
      box(side * 14, k * 0.32, -3 - k * 0.52, 4.66, 0.34, 0.6, pale);
    }
  }
  if (!occupied) {
    // An empty signal pole, ammunition chests, a handcart and cold hearths.
    for (const x of [-17, 17]) {
      l.drum(x, 13, 10, 0, 0.83, 2.37, 1.92, pale);
      l.drum(x, 13, 10, 0.84, 0.26, 1.69, 1.74, black, 0.46);
    }
    l.drum(15, -3, 7, 3, 15.6, 0.12, 0.08, gold);
    box(15, 17.9, -3, 6.8, 0.15, 0.15, gold);
    for (let i = 0; i < 6; i++) {
      box(-18.6 + Math.floor(i/3)*1.2, 0, 9 + (i%3)*1.58, 1.08, 0.97, 1.4, studs);
    }
    box(11, 0.73, 13, 2.52, 0.53, 3.41, studs);
    for (const side of [-1,1]) {
      box(11+side, 0.54, 15.93, 0.13, 0.15, 4.33, gold);
      box(11+side*1.25, 0, 12.8, 0.29, 1.38, 1.36, black);
    }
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
    for (let k = 0; k < 7; k++) {
      if (i) break;
      box(0, k * 0.44, -3.96 - k * 0.49, 5.89, 0.46, 0.57, pale);
    }
  }
  box(0, 14.88, -15, 40.4, 0.49, 16.21, pale);
  box(0, 8.97, -7.25, 39.2, 0.39, 1.34, pale);
  for (const k of [-1,1]) {
    const z = -15 + k*8.67;
    l.face([-20.77,15.31,z],[20.77,15.31,z],[16.4,23,-15],[-16.4,23,-15],slate,1,9,4);
    l.face([k*20.77,15.31,-23.67],[k*20.77,15.31,-6.33],[k*16.4,23,-15],[k*16.4,23,-15],slate,1,3,4);
    if (occupied) box(8.2 * k, 5.74, -6.61, 2.67, 8, 0.08, pennant);
  }
  box(0, 22.91, -15, 33.3, 0.29, 0.33, gold);
  for (const [x,z,h] of belfries) {
    const cap = h - 8.8, r = Math.abs(x) < 20 ? 4.5 : 5.43;
    l.drum(x,z,12,-9,cap+7.32,r,r-.42,slit,0.81);
    for (const y of [0.66,8.47,cap-3]) l.drum(x,z,12,y,0.48,r+0.15,r+0.15,pale);
    l.drum(x,z,12,cap-1.88,0.55,r-.1,r+.82,pale,1.2);
    l.drum(x,z,12,cap-1.33,4.18,r+.75,r+.68,pane,gain);
    l.drum(x,z,12,cap+2.85,0.46,r+.87,r+1.03,pale);
    l.drum(x,z,12,cap+3.32,5.48,r+1.28,0.18,slate,0.88);
    l.drum(x,z,7,h-.02,1.3,.21,.045,gold);
    if (occupied && z > 0) {
      const front = z+r+0.8;
      l.face([x-1.56,2,front],[x+1.56,2,front],[x+1.56,10,front],[x-1.56,10,front],pennant);
    }
  }
  return l.finish().geometry;
}

function shoreMesh(p: Point, ground: Ground, pond: boolean) {
  const geo = new T.BufferGeometry();
  const points: number[] = [], faces: number[] = [], light: number[] = [];
  const rand = random(781), n = 148;
  const rings = pond ? 17 : 24;
  for (let j = 0; j <= rings; j++) for (let i = 0; i < n; i++) {
    const a = i * TAU / n, r = j / rings;
    const s = Math.sin(a), c = Math.cos(a);
    const w = 1 / Math.max(Math.abs(s)/39.4, Math.abs(c)/31.52);
    const crack = (Math.sin(a*21+r) + Math.sin(a*47-r*2) + rand()) * Math.min(r*8,1);
    const width = pond ? shore(a) * (0.986 + r * .432) : w + r * 8;
    const x = s * (width * (pond ? 126 : 1) + crack * 1.2);
    const z = c * (width * (pond ? 98 : 1) + crack * 1.2);
    const depth = Math.min(-12, ground.base(p.x+x, p.z+z) - p.y - 33);
    const y = (pond ? mix(8,depth,ease((r - 0.25) / 0.75)) - (1-ease(r*4))*9 : mix(-0.1,depth,r))
      + (rand()-0.5)*2.4*Math.min(1,r*6);
    points.push(x, y, z);
    light.push(0.49 + 0.2 * rand() + 0.37 * (1-r));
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

function reservoir(stage: Stage) {
  const geometry = new T.CircleGeometry(1,148).rotateX(-PI/2);
  const position = geometry.attributes.position;
  for (let i=1; i<position.count; i++) {
    const x=position.getX(i), z=position.getZ(i);
    const r=shore(Math.atan2(x,z));
    position.setXYZ(i, x*r*126, 0, z*r*98);
  }
  geometry.computeBoundingSphere();
  const material = new T.ShaderMaterial({
    uniforms: { weatherTime: {value:0}, night: stage.world.night, flow: { value: stage.world.flow } },
    vertexShader: /* glsl */ `
      varying vec3 vWorld;
      void main(){
        vWorld=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(vWorld,1.);
      }`,
    fragmentShader: /* glsl */ `
      ${atmosphere}
      uniform sampler2D flow;
      varying vec3 vWorld;
      void main(){
        vec2 p = vWorld.xz*.009;
        vec3 v = normalize(cameraPosition-vWorld);
        vec3 q = texture2D(flow,p+weatherTime*.0019).rgb;
        vec3 fine = texture2D(flow,p*vec2(5.,15.)+weatherTime*.01).rgb;
        float sheen = .5+.4*sin(vWorld.z*2.+fine.g*4.+q.g*19. +weatherTime);
        vec3 col=mix(vec3(.022,.062,.084),vec3(.14,.28,.41),sheen*pow(1.-v.y,1.3)+.14*q.r);
        col+=vec3(.32,.5,.77)*pow(max(.0, dot(v,normalize(vec3(-.27,.36,.87))))+.08*fine.r, 94.);
        gl_FragColor=vec4(aerialPerspective(col,vWorld),1.);
        ${finish}
      }`
  });
  return new T.Mesh(geometry,material);
}

function veil(stage: Stage) {
  const fabric = new T.PlaneGeometry(2020, 784, 64, 14);
  const material = new T.ShaderMaterial({
    uniforms: { flow: { value: stage.world.flow }, t: { value: 0 } },
    transparent: true, depthWrite: false, side: T.DoubleSide, forceSinglePass: true, blending: T.AdditiveBlending,
    vertexShader: /* glsl */ `
      varying vec2 p;
      uniform float t;
      void main() {
        p=position.xy;
        vec3 v=position;
        v.z+=sin(p.x*.035+t*.134)*3.6+sin(p.x*.075+.1*t-p.y*.004)*1.1;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(v,1.);
      }`,
    fragmentShader: /* glsl */ `
      uniform float t;
      uniform sampler2D flow;
      varying vec2 p;
      void main(){
        vec2 q=vec2(p.x*.0038,p.y*.0019);
        float h = p.y*.0033 + .11*sin(p.x*.023) + .064*cos(.063*p.x+t*.44);
        float strength = texture2D(flow, vec2(q.x*.43+t*.003,q.y)).g;
        float ribs = texture2D(flow, vec2(q.x*3.52+h*.17+t*.017,q.y*.25-t*.009)).r;
        float knot = texture2D(flow, q*vec2(37.,1.3)+vec2(t*.033,q.y*.4-t*.18)).g;
        float band = 1.-smoothstep(-.12,.42,abs(h-.23)-strength*.14);
        float sheet = band*(.18+.34*knot+1.11*pow(ribs,2.))*(.37+strength);
        float thread = exp(-abs(h-.28+strength*.3)*71.)*(.7+.3*ribs);
        vec3 light = mix(vec3(.15,.62,1.24), vec3(.56,.32,.82), smoothstep(.2,.48,h));
        light*=sheet*.38+thread*.49;
        float rune = abs(fract((p.x+42.)/106.)-.5);
        float glyph = abs((p.y-61.)/155.);
        float diamond = min(abs(rune+glyph-.181),abs(rune+glyph-.117));
        light+=vec3(.79,.613,.33)*(1.-smoothstep(.0001,.01,diamond))*(1.3-ribs);
        gl_FragColor = vec4(light, .59);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const mesh = new T.Mesh(fabric, material);
  mesh.name = 'Southeastern wards';
  mesh.position.set(0, 15, wards);
  return mesh;
}

export class Forts {
  readonly root = new T.Group();
  private water;
  private curtain;
  private stone;

  constructor(stage: Stage, land: Ground) {
    const atlas = stage.world.castle.children[0] as T.Mesh<T.BufferGeometry,T.ShaderMaterial>;
    this.stone = facade(atlas.material.uniforms.stonework.value,stage.world.flow);
    this.stone.uniforms.night = stage.world.night;
    const bed = rockMaterial(stage.kit.mat.strata,this.stone.uniforms.weatherTime);
    bed.uniforms.night = stage.world.night;
    bed.side = T.DoubleSide;
    this.curtain = veil(stage);
    this.water = reservoir(stage);
    this.water.position.copy(lake);
    const beach = new T.Mesh(shoreMesh(lake,land,true),bed);
    beach.position.copy(lake);
    this.root.add(beach, this.water, this.curtain);
    for (const p of forts) {
      const g = new T.Mesh(garrison(p === headquarters),this.stone);
      const slope = new T.Mesh(shoreMesh(p,land,false),bed);
      g.position.copy(p);
      slope.position.copy(p);
      this.root.add(slope,g);
    }
    stage.scene.add(this.root);
  }

  update(t: number, camera: T.PerspectiveCamera, air: Air, night: boolean) {
    this.curtain.visible = night && camera.position.z > wards - 250;
    this.curtain.material.uniforms.t.value = t;
    this.stone.uniforms.weatherTime.value = t;
    this.water.material.uniforms.weatherTime.value = t;
    const p = headquarters;
    if (camera.position.distanceTo(p)>610) return;
    for (const [i,[x,z,h]] of belfries.entries()) {
      const u = p.x + x, y = p.y + h + 1.48, v = p.z+z;
      air.flame.put(u, y, v, 4.3, 5.8, .95, 12*i, 1,0.68,0.24);
      air.motes.put(u, y, v, 18, 18, .42, 3*i, 1,.38,.076);
      air.plume.put(u+1.64, y+6, v+1.4, 6, 16, .53, 3*i, .22,.18,.14);
    }
  }
}
