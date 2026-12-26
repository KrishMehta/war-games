import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import { PI, TAU } from '../sim/course';
import { footing } from '../sim/keep';
import { distance, towers, type Ground, type Obstacle } from '../sim/land';
import type { Air } from './air';
import { Fall } from './keep-fall';
import { facade, masonry, type Section } from './keep-masonry';
import { crag, rockMaterial } from './keep-rock';
import { V } from './kit';
import type { Stage } from './stage';

type Keep = { site: Obstacle; walls: T.Mesh; parts: Section[] };

export class Keeps {
  readonly root = new T.Group();
  private readonly material: T.ShaderMaterial;
  private readonly keeps: Keep[] = [];
  private fall?: Fall;
  private elapsed = 0;

  constructor(stage: Stage, private land: Ground, fourth?: Obstacle) {
    this.root.name = 'Watchtowers';
    const academy = stage.world.castle.children[0] as T.Mesh<T.BufferGeometry, T.ShaderMaterial>;
    this.material = facade(academy.material.uniforms.stonework.value, stage.world.flow);
    const rock = rockMaterial(stage.kit.mat.strata, this.material.uniforms.weatherTime);
    const sites = fourth ? [...towers, fourth] : towers;
    sites.forEach((site, i) => {
      const floor = land.base(site.x, site.z);
      const { geometry, parts } = masonry(i, site.y - footing(site, floor), site === fourth);
      const walls = new T.Mesh(geometry, this.material);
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

  update(t: number, camera: T.PerspectiveCamera, struck: number, elapsed: number, air: Air) {
    this.material.uniforms.weatherTime.value = t;
    const hit = this.keeps[struck];
    for (const keep of this.keeps) {
      const g = keep.walls.geometry;
      const distant = keep !== hit && distance(camera.position, keep.site) > 160;
      g.setDrawRange(0, distant ? g.userData.exterior : Infinity);
      keep.walls.frustumCulled = keep !== hit;
    }
    if (this.fall && (hit?.site !== this.fall.site || elapsed < this.elapsed)) {
      this.fall.reset();
      this.fall = undefined;
    }
    this.elapsed = elapsed;
    const flash: T.Vector4 = this.material.uniforms.flash.value;
    flash.w = 0;
    if (!hit) return;
    if (elapsed < 0.59) {
      flash.set(hit.site.x, hit.site.y, hit.site.z, (1 - elapsed / 0.59) ** 2);
    }
    this.fall ??= new Fall(hit.site, this.land, hit.walls.geometry, hit.parts);
    this.fall.advance(elapsed);
    if (distance(camera.position, hit.site) < 720) this.fall.dust(elapsed, air);
  }
}

export function crystalEgg(): T.Object3D {
  const egg = new T.Group();
  egg.name = 'First Wing crystal';
  const radius = (y: number) => 0.438 * Math.sqrt(1 - y * y) * (1 - y * 0.187);
  const crystal = new T.SphereGeometry(1, 12, 10);
  const points = crystal.getAttribute('position');
  const tints = [];
  for (let i = 0; i < points.count; i++) {
    const y = points.getY(i);
    const a = Math.atan2(points.getX(i), points.getZ(i)) + 0.136 * (Math.floor(i / 13) % 2);
    const r = radius(y);
    points.setXYZ(i, r * Math.sin(a), y * 0.63, r * Math.cos(a));
    tints.push(0.36 + 0.24 * y, 0.73 + 0.24 * y, 1);
  }
  crystal.setAttribute('color', new T.Float32BufferAttribute(tints, 3));
  const glass = new T.MeshStandardMaterial({
    vertexColors: true, flatShading: true, emissive: 0x5fcaff, emissiveIntensity: 0.57,
    metalness: 0.65, roughness: 0.075
  });
  const filigree: T.BufferGeometry[] = [];
  for (const y of [-0.95, -0.89, -0.74, 0.81, 0.91]) {
    filigree.push(new T.TorusGeometry(radius(y), 0.016, 5, 28).rotateX(PI / 2).translate(0, y * 0.63, 0));
  }
  for (let j = 0; j < 6; j++) {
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
  const gold = new T.MeshStandardMaterial({ color: 0xffc269, metalness: 0.86, roughness: 0.19 });
  egg.add(new T.Mesh(crystal, glass), new T.Mesh(mergeGeometries(filigree), gold));
  return egg;
}
