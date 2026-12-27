import * as T from 'three';

import { sculpt, type Beast } from '../drake/anatomy';
import { bondFor, dragons, type Dragon } from '../drake/bonds';
import { paints, type Art } from '../drake/loft';
import { animate, soar } from '../drake/pose';
import { createRider, type Rider } from '../rider';
import { saddle } from '../saddle';
import { courser, redGuard } from './pennants';
import { ease, type Point, PI } from '../sim/course';
import type { Flight } from '../sim/flight';

export type Bird = Point & { yaw: number; pitch: number; roll: number };
export type Stance = { fly: number; mount: number; impact: number; reach?: number; jaw?: number; watch?: number; support?: number };

export class Mount {
  readonly root = new T.Group();
  readonly beast: Beast;
  readonly tack?: ReturnType<typeof saddle>;
  readonly scale: number;
  private elapsed = 0;

  constructor(art: Art, readonly spec: Dragon, high: boolean, readonly rider?: Rider, index = 0) {
    const beast = this.beast = sculpt(high, art, spec);
    this.scale = spec.scale;
    beast.group.scale.setScalar(spec.scale);
    beast.group.position.y = -3.38 * spec.scale;
    this.root.add(beast.group);
    this.root.name = spec.name + ' in flight';
    if (rider) this.tack = saddle(beast, rider, index, !high);
    if (!high) this.root.traverse(o => { o.castShadow = o.receiveShadow = false; });
  }

  place(p: Bird) {
    this.root.position.copy(p);
    this.root.rotation.set(-p.pitch, PI - p.yaw, p.roll, 'YXZ');
  }

  pose(dt: number, p: Bird, t: number, beat: number, power: number, stance?: Stance) {
    const m = soar(t, beat, p.roll);
    m.power = power;
    m.watch *= 0.38;
    if (stance) {
      m.fly = stance.fly;
      m.guard = 0.8 * stance.impact;
      m.impact = stance.impact;
      m.reach = stance.reach ?? 0;
      m.jaw = stance.jaw ?? 0;
      m.watch = stance.watch ?? m.watch;
    }
    animate(this.beast, m);
    if (this.tack && this.rider?.group.parent === this.tack.seat) {
      this.tack.update(dt, p.roll, p.pitch, stance?.mount ?? 1, power, stance?.support);
    }
  }

  fly(dt: number, p: Bird, t: number, camera: T.Camera, phase: number, power = 0.72) {
    this.place(p);
    const d = camera.position.distanceToSquared(p);
    this.elapsed += dt;
    if (this.elapsed < (d > 150000 ? 0.093 : d > 36000 ? 0.048 : d > 6600 ? 0.025 : 0)) return;
    this.pose(this.elapsed, p, t, phase, power);
    this.elapsed = 0;
  }

  dispose() {
    this.root.removeFromParent();
    this.tack?.dispose();
    this.rider?.dispose();
    this.beast.skeleton.dispose();
    this.beast.group.children.forEach(o => {
      if (o instanceof T.Mesh) o.geometry.dispose();
    });
  }
}

export class Flock {
  readonly root = new T.Group();
  hero!: Mount;
  companion: Mount;
  private detailed: Art;
  private far: Art;
  private other = new Map<number, Mount>();
  private pending = new Map<number, Promise<void>>();
  private request = 0;

  static async create(scene: T.Scene) {
    const [high, low, rider] = await Promise.all([paints(true), paints(false), createRider(0)]);
    const flock = new Flock(high, low);
    flock.hero = new Mount(high, dragons.Tairn, true, rider);
    scene.add(flock.root);
    flock.root.add(flock.hero.root);
    return flock;
  }

  private constructor(high: Art, low: Art) {
    this.detailed = high;
    this.far = low;
    this.companion = new Mount(high, dragons.Andarna, true);
    this.root.add(this.companion.root);
  }

  async select(index: number) {
    const seq = ++this.request;
    const spec = bondFor(index)[0];
    if (this.hero.spec === spec) return true;
    const rider = await createRider(index);
    if (seq !== this.request) {
      rider.dispose();
      return false;
    }
    this.hero.dispose();
    this.hero = new Mount(this.detailed, spec, true, rider, index);
    this.root.add(this.hero.root);
    return true;
  }

  prepare(indices: number[]) {
    return Promise.all(indices.map(i => {
      if (this.other.has(i)) return;
      if (i >= 11) {
        const m = new Mount(this.far, courser(i), false);
        redGuard(m, i);
        this.other.set(i, m);
        m.root.visible = false;
        this.root.add(m.root);
        return;
      }
      if (!this.pending.has(i)) {
        const task = createRider(i, true).then(rider => {
          const m = new Mount(this.far, bondFor(i)[0], false, rider, i);
          this.other.set(i, m);
          m.root.visible = false;
          this.root.add(m.root);
        }).finally(() => this.pending.delete(i));
        this.pending.set(i, task);
      }
      return this.pending.get(i);
    }));
  }

  start(dt: number, f: Flight, t: number, pose?: Stance, stand = false) {
    const rider = this.hero.rider!.group;
    const seat = this.hero.tack!.seat;
    if (!stand && rider.parent !== seat) seat.add(rider);
    this.other.forEach(m => m.root.visible = false);
    this.hero.root.visible = true;
    this.hero.place(f);
    this.hero.pose(dt, f, t, f.beat, f.power, pose);
    this.companion.root.visible = false;
  }

  mount(index: number) {
    return this.other.get(index);
  }

  wingman(index: number, dt: number, p: Bird, t: number, cam: T.Camera) {
    const m = index === -1 ? this.companion : this.other.get(index);
    if (m) {
      m.root.visible = true;
      const phase = t * 3.58 * m.spec.cadence + index * 1.8;
      m.fly(dt, p, t, cam, phase, 0.12 + 0.8 * ease(0.48 + 0.72 * Math.sin(t * 0.96 + index * 3.45)));
    }
    return m;
  }
}
