import { clamp, damp, ease, mix, PI, wrap, type Point } from './course';
import { advance, aim, guide, type Command, type Flight, type Pilot } from './flight';
import { keepCeiling } from './keep';
import { bearing, distance, flat, type Ground, translate } from './land';
import type { Chime, Marker, Wingman } from './match';
import { follow, orbit, steer } from './navigation';
import type { Result } from './play';

export const spire = { x: 78, z: -185, y: 56, radius: 17, name: 'Signal spire' };
const entry = { x: 208, y: 166, z: -42 };
const heading = -0.31;
const drop = translate(entry, heading, 42, -0.35, -24);
export const duelLength = 4.8;
export const holdTime = 6;
export const discharge = 1.04;
export type Phase = 'approach' | 'attack' | 'fall' | 'still' | 'catch' | 'channel' | 'strike' | 'ash';

export interface Memory {
  seed: number;
  time: number;
  holder: number;
  danger: number;
  passes: number;
  counters: number;
  drew?: boolean;
  wing: number[][];
}

// The attack, the catch and the lightning are distinct states. Only the
// player can stop the fall, make the catch or release the charge.
export class Rescue {
  phase: Phase = 'approach';
  age = 0;
  fall = 0;
  elapsed = 0;
  impact = -1;
  charge = 0;
  diving = false;
  practiceStrike = false;
  origin = { ...entry };
  target = { ...drop };
  result: Result | null = null;
  private start = { ...entry, yaw: heading };
  private speed = 0;
  private missed = -1;
  private launch = { ...drop, yaw: heading };
  transfer = 0;

  constructor(readonly f: Flight, readonly land: Ground, readonly jack: Wingman, readonly liam: Wingman,
    readonly chime: Chime, readonly drill = false) {
    chime('danger', liam);
    if (drill) this.duel();
  }

  get stopped() { return this.phase === 'still'; }
  get riding() { return this.phase === 'catch' || this.phase === 'channel' || this.phase === 'strike' || this.safe; }
  get safe() { return this.phase === 'ash'; }
  get airborne() { return this.phase === 'approach' || this.phase === 'channel' || this.safe; }
  get distance() { return distance(this.f, this.target); }
  get beneath() { return this.target.y - this.f.y; }
  get close() { return this.diving && flat(this.f, this.target) < 12.5 && this.beneath > 0.32 && this.beneath < 13; }
  get ready() { return this.charge >= 0.94 && this.aligned; }
  get aligned() {
    return distance(this.f, spire) < 285 && aim(this.f, spire) < 0.52 && this.land.visible(this.f, spire, 18);
  }
  get worldRate() {
    if (this.stopped) return 0;
    if (this.phase === 'attack' || this.phase === 'fall' || this.phase === 'catch') return 0.43;
    if (this.phase === 'strike') return 0.6;
    return 1;
  }
  get warning() { return this.missed > this.elapsed; }

  markers(): Marker[] {
    switch (this.phase) {
      case 'approach': return [{ point: entry, name: 'Reach Liam', color: 'blue', active: true }];
      case 'still': return this.diving ? [{ point: this.target, name: 'Liam', color: 'blue', active: true }] : [];
      case 'channel': return [{ point: spire, name: this.ready ? 'Release' : 'Spire', color: 'gold', active: true }];
      default: return [];
    }
  }

  private begin(phase: Phase) {
    this.phase = phase;
    this.age = 0;
    this.missed = -1;
  }

  duel() {
    this.begin('attack');
    this.start = { ...this.f };
    this.chime('horn');
    this.crossing(0);
  }

  private crossing(t: number) {
    // The cut follows the attacker across the gap. During the close shot
    // Tairn finishes the approach and rolls onto the rescue line.
    const direction = heading + 0.14;
    const intercept = translate(drop, direction, (t - duelLength) * 9.2, 1.6 + 12.3 * ease((t - 2.76) / 2.06), -1.98);
    const leap = ease((t - 0.3) / 1.55);
    Object.assign(this.liam, intercept, { yaw: direction + 0.61 * ease((t - 2.63) / 1.82), roll: -0.04 + 0.41 * ease((t - 2.66) / 1.53),
      pitch: 0.025 - 0.16 * ease((t - 3) / 1.5), speed: 21 });
    Object.assign(this.jack, translate(intercept, direction, -5 + t * 1.64, 10.1 - 4.64 * leap + 15 * ease((t - 2.26) / 2.9),
      5.45 - 1.4 * leap + 5 * ease((t - 2) / 2)), { yaw: direction + 0.26 * leap, roll: 0.52, pitch: 0.12, speed: 24 });
    const u = ease(t / 3.48);
    const from = translate(entry, heading, Math.min(0, (t - duelLength) * 9.2));
    this.f.x = mix(this.start.x, from.x, u);
    this.f.y = mix(this.start.y, from.y, u);
    this.f.z = mix(this.start.z, from.z, u);
    this.f.yaw = this.start.yaw + wrap(heading - this.start.yaw) * u;
    this.f.roll *= 1 - u;
    this.f.pitch *= 1 - u;
    this.f.speed = 24;
    this.f.warning = false;
  }

  command(action: Command) {
    if (this.result) return;
    if (action === 'power' && this.phase === 'fall') {
      this.begin('still');
      this.chime('stop');
    } else if (this.stopped && action === 'pass') {
      if (!this.close) {
        this.missed = this.elapsed + 1.2;
        return;
      }
      this.begin('catch');
      this.origin = { ...this.target };
      this.launch = { ...this.jack };
      this.start = { ...this.f };
      this.speed = this.f.speed;
      this.chime('catch');
    } else if (this.phase === 'channel' && action === 'strike') {
      if (!this.ready) {
        this.missed = this.elapsed + 1.1;
        this.chime('click');
        return;
      }
      this.origin = { ...this.f };
      this.begin('strike');
      this.chime('danger');
    }
  }

  private loss(event: string) {
    this.result = { title: 'Liam fell', event, won: false,
      detail: 'Ask Andarna to stop time as he falls. Point down, fly just beneath him and make the catch.' };
  }

  pilot(pilot: Pilot) {
    if (this.phase === 'approach') return follow(this.f, entry, this.land, pilot);
    if (this.phase !== 'channel') return pilot;
    const d = flat(this.f, spire);
    const target = d > 60 ? { ...spire, y: spire.y + 14 } : orbit(spire, 95, bearing(spire, this.f) + 1.3, 38);
    const input = follow(this.f, target, this.land, pilot, 17);
    const unsteady = 0.135 * Math.sin(this.age * 5.86) + 0.06 * Math.cos(this.age * 13.9);
    return { ...input, turn: input.turn + unsteady, brake: input.brake || (pilot.follow && d < 162) };
  }

  private dive(dt: number, pilot: Pilot) {
    const f = this.f;
    if (pilot.lift < -0.1) this.diving = true;
    if (this.diving) {
      const step = dt * (this.close ? 0.117 : 1);
      const steer = guide(f, this.target);
      const angle = Math.atan2(5.8 - this.beneath, Math.max(3, flat(f, this.target)));
      const limit = pilot.follow ? clamp(angle / 1.19 + 0.123, 0.06, 1) : 0.612 + 0.066 * this.fall;
      const lift = Math.max(pilot.lift, -limit);
      const turn = pilot.turn || (pilot.follow && flat(f, this.target) > 8 ? steer.turn : 0);
      if (advance(f, { ...pilot, turn, lift }, this.land, step) === 'impact') {
        return this.loss('There was no room left to turn beneath him.');
      }
    }
    if (this.age > holdTime || this.beneath > 32 && this.diving && this.f.y < drop.y - 26) this.loss('Time resumed before you caught him.');
  }

  tick(dt: number, pilot: Pilot) {
    const f = this.f;
    const step = dt * this.worldRate;
    this.age += dt;
    this.elapsed += dt;
    const t = this.age;
    if (this.phase === 'strike' && this.impact < 0 && this.age >= discharge) {
      this.impact = 0;
      this.chime('lightning');
    }
    if (this.impact >= 0) {
      this.impact += dt;
      this.land.obstacles[3].y = keepCeiling(spire.y, this.impact);
      if (this.impact > 0.58 && this.impact - dt <= 0.58) this.chime('collapse', spire);
    }
    if (this.phase === 'approach') {
      const watch = orbit(entry, 47, t * 0.36, -19);
      steer(this.liam, watch, dt, this.land, 36);
      steer(this.jack, translate(this.liam, this.liam.yaw, 0, 17, 7), dt, this.land, 42);
      if (t > 4 && distance(f, entry) < 109) this.duel();
      else if (t > 32) this.loss('You couldn’t reach the fight in time.');
      return;
    }
    if (this.phase === 'attack') {
      this.crossing(t);
      f.beat += step * 3.32;
      if (t >= 2.72 && t - dt < 2.72) this.chime('hit');
      if (t >= duelLength) {
        this.begin('fall');
        this.chime('fall');
      }
      return;
    }
    if (this.stopped) return this.dive(dt, pilot);
    if (this.phase === 'fall') {
      this.fall += step;
      const s = this.fall;
      this.target = translate(drop, heading, 10 * s, 0.76 * s, -4.6 * s - 4.905 * s * s);
      f.beat += step * 3.14;
      f.pitch = -0.19 * ease(t / 1.5);
      const move = translate(f, heading, step * 7);
      Object.assign(f, move);
      if (t > 3.95) this.loss('Andarna never heard the call. Liam slipped below the ridge.');
    } else if (this.phase === 'catch') {
      const u = ease(t / 1.83);
      const end = translate(this.origin, heading, 10 + 8 * t, 0.5, -4 - 7 * Math.sin(PI * u));
      Object.assign(f, { x: mix(this.start.x, end.x, u), y: mix(this.start.y, end.y, u),
        z: mix(this.start.z, end.z, u), yaw: heading, roll: -0.28 * Math.sin(PI * u) });
      f.beat += step * 4.17;
      f.pitch = damp(f.pitch, 0.34 * Math.sin(PI * u) + 0.035, 2.75, dt);
      f.speed = mix(this.speed, 19, u);
      if (t >= 2.55) {
        if (this.drill && !this.practiceStrike) this.result = { won: true, title: 'Catch secured', event: 'Tairn caught Liam beneath the fall.',
          detail: 'You found the line in ' + (this.elapsed - duelLength - 2.55).toFixed(1) + ' s.' };
        else this.begin('channel');
      }
    } else if (this.phase === 'channel') {
      this.charge = clamp(this.charge + dt * (this.aligned ? 0.94 : -0.62));
    } else if (this.phase === 'strike') {
      const p = translate(f, f.yaw, step * 12);
      p.y += step * 5;
      Object.assign(f, p);
      f.pitch = damp(f.pitch, 0.31, 3.6, dt);
      f.beat += step * 3.3;
      if (this.impact > 4.7) {
        this.begin('ash');
        if (this.practiceStrike) this.result = { won: true, title: 'Rescue complete',
          event: 'Liam is safe and the signal spire has fallen.',
          detail: 'In the exercise, rejoin the flag after the strike. Your squad still has to bring the egg home.' };
      }
    }
    steer(this.liam, translate(f, f.yaw, 19, -40, 9), step, this.land, 37);
    if (this.riding && this.transfer < 1) {
      this.transfer = Math.min(1, this.transfer + dt / 3.67);
      const u = this.transfer;
      const exit = translate(spire, -1.52, 2, -3, 6);
      const yaw = bearing(this.launch, exit);
      this.jack.yaw = this.launch.yaw + wrap(yaw - this.launch.yaw) * ease(u * 3.83);
      this.jack.x = mix(this.launch.x, exit.x, u);
      this.jack.z = mix(this.launch.z, exit.z, u);
      this.jack.y = mix(this.launch.y, exit.y, u);
      this.jack.roll = -0.63 * Math.sin(PI * u);
      this.jack.pitch = -0.44 + 0.72 * ease((u - 0.78) / 0.22);
    } else steer(this.jack, orbit(spire, 60, -0.71 + this.elapsed * 0.45, this.safe ? 70 : 22), step, this.land, 38);
  }
}
