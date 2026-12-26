import { landing } from '../scene/field';
import { Dive } from './dive';
import { Landing } from './landing';
import { Battle } from './battle';
import { Border, type Order } from './border';
import { Match, type Chime } from './match';
import { bondFor } from '../drake/bonds';
import { clamp, ease, mix, PI } from './course';
import { advance, flight, STEP, type Pilot, type Command } from './flight';
import { Ground, translate } from './land';

export type Mode = 'title' | 'lesson' | 'free' | 'formation' | 'dive' | 'match' | 'contest' | 'rescue' | 'resson' | Order;
export type Result = { won: boolean; title: string; detail: string; event: string };
export const summit = 2.38;
export const mountTime = 0.38;
export const downstroke = 5.21;
export const airTime = 10.68;

export class Sortie {
  f = flight();
  time = 0;
  clock = 0;
  goal = 0;
  practice = 0;
  result: Result | null = null;
  landing?: Landing;
  dive?: Dive;
  match?: Match;
  border?: Border;
  battle?: Battle;
  companion = { ...this.f };

  constructor(readonly mode: Mode, readonly land: Ground, index = 0, readonly seed = 1, readonly chime: Chime = () => {}) {
    this.f = flight(['lesson', 'match', 'rescue', 'resson'].includes(mode) ? 0 : index);
    land.obstacles = [];
    land.frontier = mode === 'resson' || mode === 'night' || mode === 'choice' || mode === 'eltuval';
    if (mode === 'night' || mode === 'choice' || mode === 'eltuval') {
      if (index) this.f = flight();
      this.border = new Border(mode, this.f, land, chime);
    }
    if (mode === 'resson') this.battle = new Battle(this.f, land, seed, chime);
    if (mode === 'free') this.landing = new Landing(this.f, land);
    if (mode === 'dive') {
      this.dive = new Dive(this.f, chime);
      this.chime('horn');
    }
    if (mode === 'match' || mode === 'contest' || mode === 'rescue' || mode === 'formation') {
      this.match = new Match(this.f, land, seed, chime, mode === 'match', mode === 'rescue', mode === 'formation');
    }
    if (mode === 'lesson') {
      this.f = flight(0, landing, PI);
      this.f.y += 3.38 * bondFor(0)[0].scale;
      this.f.speed = 0;
      this.f.beat = 1.35;
    }
    this.positionCompanion(0);
  }

  get launching() { return this.mode === 'lesson' && this.time < summit + airTime; }
  get mount() { return clamp((this.time - summit - mountTime) / 3.8); }

  private positionCompanion(dt: number) {
    const f = this.f, t = this.clock - summit;
    const catchUp = this.launching ? ease((t - 5.3) / 3) : 1;
    const a = translate(f, f.yaw, 14 + Math.cos(t * 0.49) * 3, 12.1 + Math.sin(t * 0.41) * 3, 4 + Math.sin(t * 1.17));
    const w = dt ? 1 - Math.exp(-dt * 3.3) : 1;
    const c = this.companion;
    c.x = mix(c.x, mix(landing.x - 4.6, a.x, catchUp), w);
    c.y = mix(c.y, mix(landing.y + 1.23 + 8 * ease((t - 4.43) / 1.86), a.y, catchUp), w);
    c.z = mix(c.z, mix(landing.z + 5.4, a.z, catchUp), w);
    c.y = Math.max(c.y, this.launching && t < 5.75 ? landing.y + 1.23 : this.land.top(c.x, c.z) + 4);
    c.yaw = f.yaw - 0.14 + Math.sin(t) * 0.09;
    c.roll = clamp(f.roll + Math.sin(t * 1.6) * 0.18, -1.09, 1.09) * catchUp;
    c.pitch = f.pitch * 0.76;
  }

  private launch(dt: number) {
    const f = this.f, t = this.clock - summit;
    const rise = ease((t - 4.88) / 0.91);
    const bank = ease((t - 5.7) / 3.5);
    f.pitch = 0.32 * rise - 0.38 * bank;
    f.speed = 25 * ease((t - 5.06) / 2.85);
    f.beat = 1.54 + Math.max(t - 4.65, 0) * 3.17;
    f.power = ease((t - 4.15) / 0.62) * (1 - bank * 0.81);
    f.roll = -Math.sin(PI * bank) * 0.99;
    f.yaw = mix(PI, 1.13, bank);
    f.x += f.speed * Math.sin(f.yaw) * dt;
    f.z -= f.speed * Math.cos(f.yaw) * dt;
    f.y += (Math.sin(f.pitch) * f.speed + 14 * Math.sin(PI * rise)) * dt;
    f.clearance = f.y - this.land.top(f.x, f.z);
  }

  command(command: Command) {
    if (command === 'land' && this.landing) {
      this.landing.toggle();
      this.chime(this.landing.active ? 'signal' : 'click');
    }
    this.match?.command(command);
    this.border?.command(command);
    this.battle?.command(command);
  }

  tick(input: Pilot) {
    if (this.result) return;
    this.time += STEP;
    const rescue = this.match?.rescue;
    const dt = STEP * (rescue?.worldRate ?? this.battle?.rate ?? 1);
    this.clock += dt;
    const f = this.f;
    if (this.mode === 'title') {
      const t = this.time;
      f.x = 83 + 5 * Math.sin(0.1 * t);
      f.y = 70 + 1.6 * Math.sin(0.76 * t);
      f.z = 14 + 3 * Math.cos(t * 0.08);
      f.yaw = 4.32 + 0.115 * Math.sin(0.19 * t);
      f.roll = 0.285 + 0.125 * Math.sin(t * 0.43);
      f.pitch = 0.026 + 0.055 * Math.sin(t * 0.87);
      f.beat = 3.08 + 2.78 * t;
      f.power = 0.13 + 0.48 * ease(Math.cos(0.55 * t));
    } else if (this.launching) this.launch(STEP);
    else {
      const pilot = this.match?.pilot(input) ?? this.border?.pilot(input) ?? this.battle?.pilot(input) ?? input;
      if (this.landing?.active) {
        const phase = this.landing.phase;
        this.landing.tick(STEP, input);
        if (this.landing.grounded && phase !== 'grounded') this.chime('land');
        if (this.landing.phase === 'takeoff' && phase !== 'takeoff') this.chime('takeoff');
      } else if (!this.border?.waiting && (!this.battle || this.battle.airborne) && (!rescue || rescue.airborne) && advance(f, pilot, this.land) === 'impact') {
        this.result = { won: false, title: 'Ground strike', event: 'The dive ran out of room.',
          detail: 'Pull up earlier. Brake before a steep turn and give the wings time to open.' };
        return;
      }
      if (this.dive) {
        this.dive.tick(STEP, this.time);
        this.result = this.dive.result;
      }
      if (this.match) {
        rescue?.tick(STEP, input);
        if (rescue && !rescue.airborne) f.clearance = f.y - this.land.top(f.x, f.z, 2.1);
        this.match.tick(dt);
        this.result = rescue?.result ?? this.match.result;
      }
      if (this.battle) {
        this.battle.tick(STEP, input);
        this.result = this.battle.result;
      }
      if (this.border) {
        this.border.tick(STEP);
        this.result = this.border.result;
      }
      if (this.mode === 'lesson') {
        const task = [Math.abs(f.roll) > 0.36, f.pitch < -0.28, f.pitch > 0.23, input.dash][this.goal];
        if (task) this.practice += STEP;
        if (this.practice > 0.32) {
          this.practice = 0;
          this.goal++;
        }
      }
    }
    if (dt) this.positionCompanion(dt);
  }
}
