import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import { PI, TAU } from '../sim/course';
import { footing } from '../sim/keep';
import { distance, towers, type Ground, type Obstacle } from '../sim/land';
import { finish } from '../world/atmosphere';
import type { Air } from './air';
import { Fall } from './keep-fall';
import { facade, masonry, type Section } from './keep-masonry';
import { crag, rockMaterial } from './keep-rock';
import { V } from './kit';
import type { Stage } from './stage';

type Keep = { site: Obstacle; walls: T.Mesh<T.BufferGeometry, T.ShaderMaterial>; parts: Section[] };

export class Keeps {
  readonly root = new T.Group();
  private readonly clock = { value: 0 };
  private readonly flash = { value: new T.Vector4(0, 0, 0, 0) };
  private readonly keeps: Keep[] = [];
  private fall?: Fall;
  private elapsed = 0;

  constructor(stage: Stage, private land: Ground, fourth?: Obstacle) {
    this.root.name = 'Watchtowers';
    const academy = stage.world.castle.children[0] as T.Mesh<T.BufferGeometry, T.ShaderMaterial>;
    const rock = rockMaterial(stage.kit.mat.strata, this.clock);
    const sites = fourth ? [...towers, fourth] : towers;
    sites.forEach((site, i) => {
      const floor = land.base(site.x, site.z);
      const { geometry, parts } = masonry(i, site.y - footing(site, floor), site === fourth);
      const material = facade(academy.material.uniforms.stonework.value, stage.world.flow, geometry);
      material.uniforms.weatherTime = this.clock;
      material.uniforms.flash = this.flash;
      const walls = new T.Mesh(geometry, material);
      walls.name = site.name;
      walls.position.copy(site);
      const spur = new T.Mesh(crag(site, land, floor), rock);
      spur.name = site.name + ' crag';
      spur.position.copy(site);
      this.root.add(walls, spur);
      this.keeps.push({ site, walls, parts });
    });
    stage.scene.add(this.root);
  }

  update(t: number, camera: T.PerspectiveCamera, struck: number, elapsed: number, air: Air, reduced = false) {
    this.clock.value = t;
    const hit = this.keeps[struck];
    for (const keep of this.keeps) {
      const g = keep.walls.geometry;
      const distant = keep !== hit && distance(camera.position, keep.site) > 160;
      g.setDrawRange(0, distant ? g.userData.exterior : Infinity);
      keep.walls.frustumCulled = keep !== hit;
      keep.walls.material.uniforms.intact.value = keep === hit ? 1 - T.MathUtils.smoothstep(elapsed, 0, 0.55) : 1;
    }
    if (this.fall && (hit?.site !== this.fall.site || elapsed < this.elapsed)) {
      this.fall.reset();
      this.fall = undefined;
    }
    this.elapsed = elapsed;
    const flash = this.flash.value;
    flash.w = 0;
    if (!hit) return;
    const brightness = reduced ? 0.035 : 0.34;
    if (elapsed < 0.59) {
      flash.set(hit.site.x, hit.site.y, hit.site.z, brightness * (1 - elapsed / 0.59) ** 2);
    }
    this.fall ??= new Fall(hit.site, this.land, hit.walls.geometry, hit.parts);
    this.fall.advance(elapsed);
    if (distance(camera.position, hit.site) < 720) this.fall.dust(elapsed, air, brightness);
  }
}

export function crystalEgg(): T.Object3D {
  const egg = new T.Group();
  egg.name = 'First Wing crystal';
  const radius = (y: number) => 0.438 * Math.sqrt(1 - y * y) * (1 - y * 0.187);
  const crystal = new T.SphereGeometry(1, 12, 10);
  const points = crystal.getAttribute('position');
  for (let i = 0; i < points.count; i++) {
    const y = points.getY(i);
    const a = Math.atan2(points.getX(i), points.getZ(i)) + 0.136 * (Math.floor(i / 13) % 2);
    const r = radius(y);
    points.setXYZ(i, r * Math.sin(a), y * 0.63, r * Math.cos(a));
  }
  // Trace one refracted ray to a second set of facets on the inside. This
  // keeps the sky glints and luminous core without a full transmission pass.
  const glass = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec3 local, view, world;
      void main() {
        local = position;
        world = (modelMatrix*vec4(position,1.)).xyz;
        view = (vec4(cameraPosition-world,0.)*modelMatrix).xyz;
        gl_Position = projectionMatrix*viewMatrix*vec4(world,1.);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 local, view, world;
      void main() {
        vec3 n = normalize(cross(dFdx(local),dFdy(local)));
        vec3 eye = normalize(view);
        vec3 axis = vec3(1.,.694,1.);
        vec3 ray = normalize(refract(-eye,n,.64)*axis);
        vec3 inner = reflect(normalize(local*axis),ray);
        vec3 facet = normalize(floor(inner*4.+.5)+.14*inner);
        vec3 rebound = reflect(ray,facet);
        float prism = dot(rebound,normalize(vec3(-.38,.82,.41)))*.5+.5;
        float heart = pow(max(0.,dot(n,eye)),4.);
        float ring = pow(1.-max(0.,dot(n,eye)),1.8);
        vec3 ice = mix(vec3(.009,.046,.133),vec3(.287,.896,1.21),prism*prism);
        ice += vec3(.17,.48,.74)*heart + vec3(.81,1.27,2.15)*ring;
        vec3 normal = normalize(cross(dFdx(world),dFdy(world)));
        vec3 sky = reflect(normalize(world-cameraPosition),normal);
        float sun = max(0.,dot(sky,normalize(vec3(.76,.233,-.54))));
        ice += vec3(5.,4.1,2.72)*pow(sun,61.) + vec3(.27,.48,.71)*max(0.,sky.y);
        ice += vec3(1.12,1.43,1.64)*pow(prism,11.);
        gl_FragColor = vec4(ice,.88+.11*ring);
        ${finish}
      }`
  });
  const filigree: T.BufferGeometry[] = [];
  for (const y of [-0.95, -0.89, -0.74, 0.81, 0.91]) {
    filigree.push(new T.TorusGeometry(radius(y), 0.016, 5, 28).rotateX(PI / 2).translate(0, y * 0.63, 0));
  }
  for (let j = 0; j < 6; j++) {
    const a = TAU * j / 6 + 0.32;
    filigree.push(new T.TorusGeometry(0.061, 0.011, 5, 14).scale(0.68, 1.52, 1).translate(0, 0, 0.449).rotateY(a));
    for (const dir of [-1, 1]) {
      const path = [];
      for (let k = 0; k <= 18; k++) {
        const u = k / 18, y = 1.9 * u - 0.95;
        const a = TAU * j / 6 + dir * 0.324 * Math.sin(u * PI * 2) + u * 0.64;
        const r = radius(y);
        path.push(V(r * Math.sin(a), y * 0.63, r * Math.cos(a)));
      }
      filigree.push(new T.TubeGeometry(new T.CatmullRomCurve3(path), 18, 0.013, 5));
    }
  }
  const gold = new T.MeshStandardMaterial({
    color: 0xffc269, metalness: 0.86, roughness: 0.19, emissive: 0x884815, emissiveIntensity: 0.36
  });
  egg.add(new T.Mesh(crystal, glass), new T.Mesh(mergeGeometries(filigree), gold));
  return egg;
}
