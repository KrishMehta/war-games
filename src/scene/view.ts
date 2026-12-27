import * as T from 'three';

import { setRiderTextureQuality } from '../rider';
import { ease, PI } from '../sim/course';
import { summit, downstroke, type Sortie } from '../sim/play';
import { translate } from '../sim/land';
import { Air } from './air';
import { Lightning } from './bolt';
import { Creatures } from './creatures';
import { landing } from './field';
import { Forts } from './forts';
import { outpost, headquarters } from '../sim/posts';
import { inspect, type Inspection, plaza } from './inspect';
import { Incident } from './incident';
import { spire } from '../sim/match';
import { Keeps, crystalEgg } from './keeps';
import { closeUp, siege } from './siege';
import { Venin } from './venin';
import { flightEffects } from './signets';
import { Signals } from './pennants';
import { Chase } from './chase';
import { Flock } from './flock';
import { Grade } from './grade';
import { mountain } from './mountains';
import { Resson } from './resson';
import { Rigging } from './rigging';
import { touchdown } from './touchdown';
import { Stillness } from './stillness';
import { Slipstream } from './slipstream';
import { Streams } from './streams';
import { type Stage, createStage, rendererFor } from './stage';
import { wardLight } from './wards';

export function initialQuality(setting: string, compact: boolean) {
  if (setting === 'high') return compact ? 2 : 3;
  return compact || setting === 'low' ? 0 : 2;
}

export class View {
  readonly lens = new Chase();
  readonly grade: Grade;
  readonly air: Air;
  readonly lightning: Lightning;
  private jets: Streams;
  private slipstream: Slipstream;
  private stillness: Stillness;
  readonly creatures: Creatures;
  private venin?: Venin;
  private town?: Resson;
  private forts?: Forts;
  private incident: Incident;
  readonly signals: Signals;
  private keeps?: Keeps;
  private egg = crystalEgg();
  private rigging: Rigging;
  private rig = new T.Group();
  readonly land;
  private scale = 1;
  private resizePending = true;
  private budget: number[] = [];
  private lastChange = 0;
  private small = matchMedia('(pointer:coarse)').matches;
  private policy = 'auto';
  private snap = true;

  static async create(canvas: HTMLCanvasElement, progress: (n: number) => void, setting: string) {
    const q = initialQuality(setting, matchMedia('(pointer:coarse)').matches);
    const renderer = rendererFor(canvas, setting !== 'low');
    setRiderTextureQuality(q);
    const [stage, flock] = await Promise.all([createStage(renderer, q, progress), Flock.create(new T.Scene())]);
    stage.scene.add(flock.root);
    return new View(renderer, stage, flock, q, setting);
  }

  private constructor(readonly renderer: T.WebGLRenderer, readonly stage: Stage, readonly flock: Flock,
    private quality: number, setting: string) {
    this.policy = setting;
    this.land = mountain(stage);
    this.grade = new Grade(renderer, stage.world, this.land);
    this.jets = new Streams(stage.scene, stage.world.flow);
    this.slipstream = new Slipstream(stage.scene);
    this.lightning = new Lightning(stage.scene);
    this.creatures = new Creatures(stage.scene);
    this.incident = new Incident();
    this.stillness = new Stillness(stage.scene);
    this.signals = new Signals(stage.scene);
    this.air = new Air(stage.scene, stage.world.flow, stage.course.braziers);
    this.rigging = new Rigging(this.rig, stage.kit);
    stage.scene.add(this.rig);
    stage.scene.add(this.egg);
    window.addEventListener('resize', () => { this.resizePending = true; });
  }

  private resize() {
    this.resizePending = false;
    const w = innerWidth, h = innerHeight;
    const cap = this.small ? (this.quality >= 2 ? 1480 : 1160) : [1440, 1640, 2070, 2680][this.quality];
    const density = this.quality === 3 ? Math.max(1.24, devicePixelRatio) : devicePixelRatio;
    const ratio = Math.min(density, cap / Math.max(w, h)) * this.scale;
    this.renderer.setDrawingBufferSize(w, h, ratio);
    this.lens.resize(w, h);
  }

  qualityMode(setting: string) {
    this.policy = setting;
    this.quality = initialQuality(setting, this.small);
    this.budget.length = 0;
    this.scale = 1;
    this.stage.setQuality(this.quality);
    setRiderTextureQuality(this.quality);
    this.resizePending = true;
  }

  adapt(seconds: number) {
    if (this.policy !== 'auto' || seconds > 0.1 || seconds < 0.003) return;
    this.budget.push(seconds);
    if (this.budget.length < 100) return;
    const avg = this.budget.reduce((a, b) => a + b) / this.budget.length;
    this.budget.length = 0;
    if (performance.now() - this.lastChange < 2200) return;
    const target = this.small ? 1 / 30 : 1 / 60;
    if (avg > 1.22 * target && this.scale > 0.67) {
      this.scale = Math.max(0.65, this.scale - 0.12);
    } else if (avg > 1.32 * target && this.quality > 0) {
      this.quality--;
      this.stage.setQuality(this.quality);
      setRiderTextureQuality(this.quality);
      this.scale = 0.84;
    } else if (avg < 1.035 * target && this.scale < 1) this.scale = Math.min(1, this.scale + 0.04);
    else return;
    this.lastChange = performance.now();
    this.resizePending = true;
  }

  async ready(run: Sortie, reduced: boolean) {
    this.recenter();
    // Submit the first full scene before accepting input. The new meshes,
    // material programs and textures can take longer than a wingbeat to upload.
    this.render(run, 0, { x: 0, y: 0, z: 0 }, reduced);
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (!fence) return;
    gl.flush();
    const start = performance.now();
    while (gl.clientWaitSync(fence, 0, 0) === gl.TIMEOUT_EXPIRED && performance.now() - start < 1200) {
      await new Promise(resolve => setTimeout(resolve, 4));
    }
    gl.deleteSync(fence);
  }

  recenter() {
    this.lens.angle = this.lens.tilt = 0;
    this.snap = true;
  }

  render(run: Sortie, dt: number, look: { x: number; y: number; z: number }, reduced: boolean, alarm = false, display?: Inspection) {
    // A buffer resize erases the last frame. Commit only when we are
    // about to replace it, even for menu changes made during a pause.
    if (this.resizePending) this.resize();
    const { stage, lens, flock } = this;
    const { f, clock, border, battle } = run;
    const darkness = alarm ? 1 : battle ? 0.28 : border?.darkness ?? 0;
    stage.world.castle.visible = stage.escarpment.root.visible = !this.land.frontier;
    this.creatures.begin();
    this.jets.begin(clock);
    const rescue = run.match?.rescue;
    const worldDt = dt * (rescue?.worldRate ?? battle?.rate ?? 1);
    const t = run.launching ? run.time - summit : run.time;
    const title = run.mode === 'title' && !display;
    const stand = display?.exhibit === 'portrait' || display?.exhibit === 'rider';
    const start = run.launching;
    const camera = lens.camera;
    const m = run.mount;
    const impact = ease(m / 0.12) * (1 - ease((m - 0.55) / 0.38));
    const launch = ease((t - 4.27) / 1.33);
    const close = battle && closeUp(battle, lens, reduced);
    if (display || close) this.snap = true;
    else if (title) lens.title(f, t, reduced);
    else if (border?.waiting) {
      const u = reduced ? 0.72 : ease(border.elapsed / 6.7);
      const choice = border.isChoice;
      const p = { ...outpost, y: outpost.y + (choice ? 7 : 6.1) };
      lens.orbit(p, choice ? 0.41 : -0.47 + u * 0.48, choice ? 0.52 : 0.51 - 0.169 * u,
        choice ? 57 : 82 - 50 * u, choice ? 0.49 : 0, choice ? 54 : 56);
    }
    else if (border?.result?.won) {
      lens.orbit({ ...headquarters, y: headquarters.y + 12 }, -0.63, 0.37, 86, 0.43, 49);
    }
    else if (start && t < 5.6) lens.mount(f, t, flock.hero.scale, reduced);
    else if (start) lens.flyby(f, t, reduced);
    else {
      lens.angle = look.x;
      lens.tilt = look.y;
      lens.chase(dt, f, this.land, reduced, this.snap);
    }
    this.snap = start || !!close;
    stage.light(stand ? f.index : -1, title || start || (!!display && !stand), darkness,
      run.mode === 'night' ? wardLight(f.z, reduced) : 0);
    flock.start(battle?.stopped ? 0 : dt, f, clock, start ? { mount: m, fly: launch, impact: impact * 0.88,
      reach: (1 - ease((t - 5.14) / 0.88)), watch: 0.37 * impact } :
      battle?.breath !== undefined && battle.breath < 1 ? { mount: 1, fly: 1, impact: 0, jaw: Math.sin(PI * battle.breath) } : run.landing?.stance, stand);
    this.slipstream.update(flock.hero.beast, f, clock, darkness, !reduced && !title && !display &&
      !close && !run.result && !run.landing?.active && !border?.waiting && !rescue?.stopped && !battle?.stopped);
    const zoom = display ? inspect(display, f, clock, dt, lens, flock, look) : 0;
    if (run.landing?.active) touchdown(lens, flock.hero, run.landing, clock, reduced);
    if (!display && f.index === 0 && (!battle || battle.alive === 2)) {
      if (title) {
        const a = translate(f, 0.78, 14.5 + 3.1 * Math.sin(t * .28), -1.5 + 1.2 * Math.cos(t * .35), 5.72 + .92 * Math.sin(t));
        flock.wingman(-1, dt, { ...a, yaw: f.yaw + 0.19, pitch: -0.06, roll: 0.08 }, t, camera);
      } else if (start && t < 6.2) {
        const bird = flock.companion;
        bird.root.visible = true;
        bird.place(run.companion);
        bird.pose(dt, run.companion, t, t * 6.58 - 2.23, 0.91, {
          fly: ease((t - 4) / 1.1), mount: 1, impact: 0.38 * ease((t - 3.7) / 0.64) * (1 - ease((t - 4.3) / 0.43))
        });
      } else flock.wingman(-1, worldDt, run.landing?.companion(run.companion, clock) ?? run.companion, clock, camera);
    }
    if (title) {
      for (const [i, index] of [8, 1, 10].entries()) {
        if (index === f.index) continue;
        // Wrap beyond both edges, even on a wide landscape phone.
        const x = ((t * 18.5 + 288) % 537) - 342;
        const p = translate(f, 0.78, 134 + i * 22, x - 26 * i, -10.5 + 5.17 * i + Math.cos(t * .72 + i) * 2.3);
        flock.wingman(index, dt, { ...p, yaw: PI * 0.72, pitch: 0.04, roll: -0.12 }, t, camera);
      }
    }
    if (this.town) this.town.root.visible = this.land.frontier;
    if (this.forts) this.forts.root.visible = this.land.frontier;
    if (this.land.frontier) {
      this.forts ??= new Forts(stage, this.land);
      this.forts.update(clock, camera, this.air, run.mode === 'night', f, reduced, this.quality);
      this.town ??= new Resson(stage, this.land);
      this.town.update(clock, camera, this.air, battle?.progress ?? [-1, -1, -1],
        battle ? 0.63 + battle.alive * 0.09 : border?.waiting ? 0.7 : run.mode === 'eltuval' ? 1 : 0.07);
    }
    if (this.venin) this.venin.root.visible = !!battle;
    if (battle) {
      this.venin ??= new Venin(stage.scene);
      this.venin.update(clock, camera, this.air, battle.ages, battle.wyverns, battle.selected, reduced);
      siege(battle, worldDt, camera, flock, this.creatures, this.air, this.jets, reduced);
    }
    if (border) {
      for (const u of border.riders) flock.wingman(u.index, dt, u, clock, camera);
      for (const [i, u] of border.fliers.entries()) this.creatures.fly('gryphon', i, u, clock, 0.78, 0, 0);
    }
    this.egg.visible = !!run.match?.eggCarrier;
    if (this.keeps) this.keeps.root.visible = !!run.match;
    if (run.match) {
      this.keeps ??= new Keeps(stage, this.land, spire);
      for (const u of run.match.units) {
        if (u.visible) flock.wingman(u.index, worldDt, u, run.match.time, camera);
      }
      const courier = run.match.eggCarrier;
      if (courier) {
        const seat = flock.mount(courier.index)!.tack!.seat;
        if (this.egg.parent !== seat) seat.add(this.egg);
        this.egg.position.set(-0.76, 0.25, -0.29);
        this.egg.rotation.set(-0.29, clock * 0.16, 0.34);
      }
    }
    this.incident.update(rescue, worldDt, lens, flock, reduced);
    const age = rescue?.impact ?? -1;
    this.keeps?.update(clock, camera, age >= 0 ? 3 : -1, Math.max(0, age), this.air, reduced);
    if (battle) this.lightning.update(battle.lightning, battle.impact, camera, reduced, false, battle.origin,
      battle.stopped ? battle : undefined);
    else this.lightning.update(age, spire, camera, reduced, true, rescue?.origin);
    if (title) this.signals.parade(flock.mount(f.index === 8 ? 1 : 8), t);
    else this.signals.update(flock, run.match?.drill ? undefined : run.match);
    if (run.match) flightEffects(run.match, this.air, this.signals.standard, reduced);
    if (run.result && run.match && (run.match.eggCarrier || run.result.title === 'Flag captured')) {
      const victory = run.result.won;
      const subject = victory ? run.match.eggCarrier! : run.match.carrier;
      const mount = subject === f ? flock.hero : flock.mount(subject.index)!;
      const seat = mount.tack!.seat;
      const centre = seat.localToWorld(new T.Vector3(victory ? -0.44 : 0.61, victory ? 0.35 : 1.21, 0));
      const eye = seat.localToWorld(new T.Vector3(victory ? -3.67 : 7.1, victory ? 3.47 : 6.4, victory ? 1.75 : 3.3));
      lens.frame(centre, eye, 0.485);
    }
    const nearWall = (stand || Math.hypot(f.x, f.z + 28) < 365) && !this.land.frontier;
    stage.course.root.visible = this.rig.visible = nearWall;
    if (nearWall) {
      this.rigging.update(clock, camera, f);
      const { stone, grass } = stage.course.field;
      stone.update(flock.hero, flock.companion);
      grass.clock.value = clock;
      grass.mesh.visible = camera.position.distanceToSquared(landing) < 119 ** 2;
    }
    stage.update(worldDt, clock, camera, stand ? plaza : f, 1.3 + 0.45 * Math.sin(clock * 0.65));
    stage.world.shade(f, stage.sun, !title && !display && !close && !border?.waiting && !start);
    this.air.draw(clock, camera, this.quality, start ? t - downstroke : run.landing?.dust ?? -1, this.land.frontier);
    const held = this.stillness.update(rescue, battle, this.renderer.domElement.height, reduced);
    this.grade.render(stage.scene, camera, this.quality, stand ? 0.18 + 0.82 * zoom : 0, darkness, held);
  }
}
