import * as T from 'three';

import { footing } from '../sim/keep';
import { distance, towers, type Ground, type Obstacle } from '../sim/land';
import type { Air } from './air';
import { Fall } from './keep-fall';
import { facade, masonry, type Section } from './keep-masonry';
import { crag, rockMaterial } from './keep-rock';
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
