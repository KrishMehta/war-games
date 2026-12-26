import { ease, PI, type Point } from './course';
import { type Command, type Flight, type Pilot } from './flight';
import { bearing, distance, flat, type Ground, translate } from './land';
import type { Chime, Marker } from './match';
import { follow, orbit, separate, spawn, steer } from './navigation';
import type { Result } from './play';
import { headquarters, lake, outpost, wards } from './posts';

export const formation = [8, 10, 6, 7, 9];
const crossing = { x: -48, y: 98, z: wards - 36 };
const meeting = { ...lake, y: 18 };
const gate = { ...outpost, y: outpost.y + 51, z: outpost.z + 25 };
const pass = { x: -309, y: 88, z: -98 };
const hq = { ...headquarters, y: headquarters.y + 46 };
export type Order = 'night' | 'choice' | 'eltuval';

export class Border {
  phase: 'wards' | 'lake' | 'outpost' | 'empty' | 'letter' | 'pass' | 'hq';
  time = 0;
  elapsed = 0;
  broken = false;
  answer = false;
  observed = false;
  result: Result | null = null;
  readonly riders;
  readonly fliers;
  private crossed = 0;
  private calls = 0;
  private relay = -100;

  constructor(readonly order: Order, readonly f: Flight, readonly land: Ground, readonly chime: Chime) {
    this.phase = order === 'night' ? 'wards' : order === 'choice' ? 'letter' : 'pass';
    const origin = order === 'night' ? { x: -154, z: 692, y: 134 } : { ...gate, y: 163 };
    const yaw = bearing(origin, this.target);
    Object.assign(f, origin, { yaw, clearance: origin.y - land.top(origin.x, origin.z) });
    this.riders = formation.map((index, i) =>
      spawn(index, translate(f, yaw, 54 - 21 * i, (i % 2 ? -1 : 1) * (32 + 14 * i), 3 * i - 2), yaw, 27));
    this.fliers = [0, 1].map(i => spawn(i, translate(meeting, PI, 14 + 60 * i, i ? 51 : -51, i * 12), 0, 21));
    if (order === 'night') chime('horn');
    if (order === 'eltuval') chime('signal');
  }

  get target(): Point {
    switch (this.phase) {
      case 'wards': return crossing;
      case 'lake': return meeting;
      case 'pass': return pass;
      case 'hq': return hq;
      default: return gate;
    }
  }

  get darkness() {
    return this.order === 'night' ? 1 - 0.72 * ease((this.time - 12) / 34) : this.order === 'choice' ? 0.41 : 0.22;
  }
  get near() { return distance(this.f, this.target) < (this.phase === 'lake' ? 143 : 127); }
  get timeLeft() { return Math.max(0, 67 - this.time); }
  get canCall() { return this.near && ((this.phase === 'lake' && !this.answer) || this.phase === 'outpost'); }
  get waiting() { return this.phase === 'empty' || this.phase === 'letter'; }
  get isChoice() { return this.phase === 'letter'; }

  get callout() {
    const t = this.elapsed;
    if (this.time - this.relay < 2.3 && !this.canCall) return 'The call falls away in the wind. Get closer.';
    if (this.phase === 'wards') {
      if (t < 4.6) return 'Xaden   “Fourth Wing, southeast to Athebyne.”';
      if (t < 9.6) return 'Liam   “The broken wards are part of the exercise. Right?”';
      if (this.f.z < wards + 85) return 'Xaden   “Stay close. Once we cross, the bond…”';
      return 'Keep pace with the formation. Cross the veil ahead.';
    }
    if (this.phase === 'lake') {
      if (this.answer) return t < 4 ? 'Flier   “We need those blades, Riorson. Another village is gone.”' :
        'Xaden   “We’ve been sending them weapons. The venin are real.”';
      if (t < 3.4) return 'Only wind. You can no longer hear the other dragons.';
      if (this.near) return 'Two gryphons at the lake. Their riders are waiting for Xaden.';
      return 'Rendezvous at the lake beyond the wards.';
    }
    if (this.phase === 'outpost') return this.near ? 'No fire on the wall. No signals from the courtyard.' :
      'The pass is quiet. Look for the garrison on the ridge.';
    if (this.phase === 'empty') return t < 3.6 ? 'Violet   “Where is everyone?”' :
      'Xaden   “They pulled the garrison. They left us a letter.”';
    if (this.phase === 'pass') return t < 5.5 ? 'Xaden   “We can still make headquarters. Stay in formation.”' :
      'Gryphon fliers are turning back to Resson.';
    return 'The signal fires at Eltuval are still burning.';
  }

  get label() {
    return { wards: 'Cross the wards', lake: 'Lake rendezvous', outpost: 'Find Athebyne',
      empty: 'The empty post', letter: 'New orders', pass: 'Clear the pass', hq: 'Reach Eltuval' }[this.phase];
  }

  markers(): Marker[] {
    if (this.waiting) return [];
    const name = { wards: 'Wards', lake: 'Fliers', outpost: 'Athebyne', pass: 'Pass', hq: 'Eltuval',
      empty: '', letter: '' }[this.phase];
    return [{ point: this.target, name, color: this.phase === 'lake' ? 'blue' : 'gold', active: true }];
  }

  command(command: Command) {
    if (command !== 'signal') return;
    if (!this.canCall) {
      this.relay = this.time;
      return;
    }
    this.chime('signal');
    this.elapsed = 0;
    if (this.phase === 'lake') this.answer = true;
    else {
      this.phase = 'empty';
      this.observed = true;
    }
  }

  pilot(control: Pilot) {
    const dest = this.target;
    if ((this.phase === 'outpost' || this.phase === 'lake') && flat(this.f, dest) < 96) {
      return follow(this.f, orbit(dest, 69, bearing(dest, this.f) + 0.98, 3), this.land, control);
    }
    return follow(this.f, dest, this.land, control);
  }

  tick(dt: number) {
    this.time += dt;
    this.elapsed += dt;
    const f = this.f;
    if (this.phase === 'wards') {
      if (this.time >= this.calls) {
        this.chime('call', this.riders[this.calls === 0 ? 0 : 1]);
        this.calls += 5.35;
      }
      if (f.z <= wards) {
        this.phase = 'lake';
        this.elapsed = 0;
        this.broken = true;
        this.crossed = this.time;
        this.chime('stop');
      }
    } else if (this.phase === 'lake' && this.answer && this.elapsed >= 8) {
      this.phase = 'outpost';
      this.elapsed = 0;
      this.chime('signal');
    } else if (this.phase === 'empty' && this.elapsed > 7.2) {
      this.phase = 'letter';
      this.elapsed = 0;
      this.chime('horn');
    } else if (this.phase === 'pass' && this.near) {
      this.phase = 'hq';
      this.elapsed = 0;
      this.chime('signal');
    } else if (this.phase === 'hq' && this.near && this.land.visible(f, hq)) {
      this.result = { won: true, title: 'Orders fulfilled', event: 'You reached Eltuval before the horn. Fourth Wing reports for the scored exercise.',
        detail: 'The gryphon fliers went back alone. From the parapet, you can still see the smoke where Resson stood.' };
    }
    if (this.order === 'eltuval' && this.timeLeft <= 0 && !this.result) {
      this.result = { won: false, title: 'The horn sounded',
        event: 'You missed the reporting window at Eltuval.', detail: 'Follow the pass through both signals. Surge on the straights.' };
    }
    for (const [i, u] of this.riders.entries()) {
      const side = i % 2 ? -1 : 1;
      const split = this.broken ? ease((this.time - this.crossed) / 5) : 0;
      const target = this.waiting ? orbit(outpost, 91 + 17 * i, this.time * 0.21 + i * 1.15, 50 + 4 * i) :
        translate(f, f.yaw, 65 - 17 * i, (34 + i * 16 + 12 * split) * side, 2.25 * i + 3 * Math.sin(i + this.time * 0.56));
      steer(u, target, dt, this.land, this.waiting ? 26 : Math.max(17, Math.min(f.speed + (distance(u, target) - 14) * 0.91, 42)));
      for (let j = 0; j < i; j++) separate(u, this.riders[j], dt, this.land);
      separate(u, f, dt, this.land);
    }
    for (const [i, u] of this.fliers.entries()) {
      const escort = this.phase === 'outpost' || this.waiting;
      const target = escort ? translate(f, f.yaw, 54 - i * 14, i ? -21 : 65, 12) :
        orbit(meeting, 62, this.time * 0.27 + 3 * i, 8 * i);
      steer(u, target, dt, this.land, escort ? 35 : 22);
      separate(u, f, dt, this.land);
    }
  }
}
