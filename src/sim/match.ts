import type { Cue } from '../audio';
import { presets } from '../rider/pose';
import { clamp, PI, wrap, type Point } from './course';
import { aim, type Command, type Flight, type Pilot } from './flight';
import { bearing, distance, flat, Ground, towers, translate } from './land';
import { follow, orbit, random, separate, spawn, steer, type Body } from './navigation';
import type { Result } from './play';
import { Rescue, spire, type Memory } from './rescue';

export const duration = 180;
const powerRange = [152, 0, 0, 167, 99, 113];
export { spire };
export const names: string[] = [...presets.map(p => p.name.split(' ')[0]), 'Kite', 'Rook', 'Flint', 'Nettle'];
export const skills = [
  ['Twin bond', `Tairn scatters pursuers within ${powerRange[0]} m. Andarna can still stop time.`],
  ['Retrieval', 'Take the flag from a rider in sight and in formation up to 90 m away.'],
  ['Ice', 'Slow pursuing dragons for 11 seconds to give the flag room.'],
  ['Metal', `Twist harness clasps within ${powerRange[3]} m to break a grapple.`],
  ['Force', `Repel attackers in sight within ${powerRange[4]} m and lower the danger bar.`],
  ['Read', `Read the hunters’ moves within ${powerRange[5]} m to evade them for six seconds.`],
  ['Erase', 'Erase the last exchange. Hunters lose track of the flag for six seconds.'],
  ['Screen', 'Have the escorts shield the flag from attack for ten seconds.'],
  ['Shadows', 'Hide the carrier from enemy sight for eight seconds.'],
  ['Rally', 'Rally the escorts to slow a flag capture for ten seconds.'],
  ['Farsight', 'Spot the guards’ turn from up to 571 m away for 16 seconds.']
] as const;

export type Role = 'escort' | 'strike' | 'guard' | 'hunter' | 'lookout';
export type Wingman = ReturnType<typeof member>;
export type Chime = (name: Cue, at?: Point) => void;
export type Marker = { point: Point; name: string; color: 'gold' | 'red' | 'blue' | 'pale'; active?: boolean };
export type Notice = { text: string; until: number; urgent: boolean };

function member(index: number, p: Point, role: Role, slot: number, yaw = 0) {
  return {
    ...spawn(index, p, yaw), role, slot, intent: 'form', diverted: 0, staggered: 0,
    memory: { x: p.x, y: p.y, z: p.z }, lastSeen: -30, located: false, visible: true
  };
}

function wing(index: number) {
  const pool = [1, 2, 3, 5, 6, 7, 9, 8].filter(i => i !== index);
  const escorts = pool.slice(0, 3);
  const strike = pool.slice(-2).reverse();
  const team = [
    ...escorts.map((i, j) => member(i, { x: [157, 71, 221][j], y: 114 + j * 2, z: 107 + j * 10 }, 'escort', j)),
    ...strike.map((i, j) => member(i, { x: 52 + j * 30, y: 142, z: -95 - j * 42 }, 'strike', j)),
    member(11, { x: 45, y: 133, z: -218 }, 'guard', 0, 2.32),
    member(12, { x: 238, y: 139, z: -222 }, 'guard', 1, -2.36),
    member(13, { x: 349, y: 154, z: 219 }, 'hunter', 0, -1.24),
    member(index === 4 ? 14 : 4, { x: -61, y: 110, z: 103 }, 'hunter', 1, 1.43)
  ];
  if (index !== 10) team.push(member(10, { x: -26, y: 137, z: -63 }, 'lookout', 0));
  return team;
}

export class Match {
  readonly units: Wingman[];
  readonly escort: Wingman[];
  readonly strike: Wingman[];
  readonly rivals: Wingman[];
  readonly hiding: number;
  readonly tactic: number;
  time = 0;
  /** -1 points to the player. Other values address escort slots. */
  holder = 0;
  danger = 0;
  passes = 0;
  counters = 0;
  drew = false;
  feints = [false, false, false];
  guardsBroke = false;
  private turn = 0;
  private claim = 0;
  private changed = 0;
  private safeUntil = 4.2;
  private veiled = 0;
  private slow = 0;
  private rally = 0;
  private powerUntil = 0;
  private scatterUntil = 0;
  private callUntil = 0;
  private spotted = 0;
  private scan = 0;
  private lure = 0;
  private lastCount = 0;
  private nextPass = 11;
  private lastIntel = -1;
  private lanes = [1, -1, 2];
  private heading = 0;
  private checked = new Set<number>();
  lastEvent = '';
  private takenAt = -1;
  private search = 0;
  private routeAngle = 0;
  private focusSince = 0;
  focus = -1;
  signal = -1;
  egg = -1;
  mark = -1;
  notice: Notice | null = null;
  result: Result | null = null;
  rescue?: Rescue;
  // Transient action receipts for the flight effects. Capture only
  // successful actions, independently of text priority and cooldowns.
  cast?: { at: number; from: Point; targets: Wingman[] };
  response?: { at: number; intercepted?: Wingman };
  private sent = 0;
  private regroup = false;

  constructor(readonly f: Flight, readonly land: Ground, readonly seed: number, readonly chime: Chime = () => {},
    readonly story = false, readonly drill = false, readonly practice = false) {
    const rand = random(seed);
    this.hiding = (seed >>> 0) % 3;
    this.tactic = Math.floor(rand() * 3);
    this.routeAngle = rand() * PI;
    this.units = wing(f.index);
    this.escort = this.units.filter(u => u.role === 'escort');
    this.strike = this.units.filter(u => u.role === 'strike');
    this.rivals = this.units.filter(u => u.role === 'guard' || u.role === 'hunter');
    land.obstacles = [...towers, { ...spire }];
    Object.assign(f, { x: 126, y: 112, z: 135, yaw: 0, clearance: 200 });
    this.say(this.holderName + '   “Stay on my wing. Take the flag when they close.”', 4.8);
    if (practice) {
      for (const u of this.units) u.visible = u.role === 'escort';
      this.say('Join the carrier on the same heading. Wait for the cloth to settle.', 4.8);
    }
    if (drill) {
      for (const u of this.units) u.visible = [4, 10].includes(u.index);
      this.startRescue();
    }
  }

  private startRescue() {
    const jack = this.units.find(u => u.index === 4)!;
    const liam = this.units.find(u => u.index === 10)!;
    this.rescue = new Rescue(this.f, this.land, jack, liam, this.chime, this.drill);
    this.focus = -1;
    this.notice = null;
  }

  checkpoint(): Memory {
    return { seed: this.seed, time: this.time, holder: this.holder, danger: this.danger, passes: this.passes,
      counters: this.counters, drew: this.drew, wing: [this.f, ...this.units].map(u => [u.x, u.y, u.z, u.yaw, u.pitch, u.roll, u.speed]) };
  }

  restore(memory: Memory) {
    const party = [this.f, ...this.units];
    if (memory.wing.length !== party.length || this.seed !== memory.seed || !this.story) return;
    for (let i = 0; i < party.length; i++) {
      const [x, y, z, yaw, pitch, roll, speed] = memory.wing[i];
      Object.assign(party[i], { x, y, z, yaw, pitch, roll, speed });
    }
    this.time = memory.time;
    this.passes = memory.passes;
    this.counters = memory.counters;
    this.drew = memory.drew === true;
    this.holder = memory.holder;
    this.danger = memory.danger;
    this.signal = this.hiding;
    this.guardsBroke = true;
    this.nextPass = this.time + 7;
    this.startRescue();
    this.rescue!.duel();
  }

  get carrier() { return this.holder < 0 ? this.f : this.escort[this.holder]; }
  get holderName() { return this.holder < 0 ? 'You' : names[this.carrier.index]; }
  get eggCarrier() { return this.egg < 0 ? null : this.strike[this.egg]; }
  get seconds() { return Math.max(0, Math.ceil(duration - this.time)); }
  get power() { return Math.max(0, Math.ceil(this.powerUntil - this.time)); }
  get cooldown() { return Math.max(0, Math.ceil(this.scatterUntil - this.time)); }
  get hidden() { return this.veiled > this.time; }
  get hot() { return this.lastCount > 0; }
  get ready() { return this.exchange() !== null && this.changed + 1.25 < this.time; }
  get retrieval() { return this.f.index === 1 && !this.power && this.holder >= 0 && this.time > this.changed + 1.25 && this.exchange(90) === -1; }
  get targeting() { return this.focus < 0 ? (this.holder < 0 ? 'Escort' : this.holderName) : towers[this.focus].name; }
  get flagged() { return this.holder < 0 ? this.f.index : this.carrier.index; }
  get signalAge() { return this.signal < 0 ? Infinity : this.time - this.sent; }
  get searchProgress() { return clamp(this.search / 3.6); }
  get intel() { return this.checked; }

  say(text: string, seconds = 3.2, urgent = false) {
    if (this.notice?.urgent && this.notice.until > this.time && !urgent) return;
    this.notice = { text, until: this.time + seconds, urgent };
  }

  get callout() {
    if (this.notice?.urgent) return this.notice.text;
    if (this.focus >= 0 && this.time - this.focusSince < 1.8) return 'Course   ·   ' + this.targeting;
    if (this.guardsBroke && this.signal < 0 && this.mark === this.hiding) return 'Both guards are turning back.';
    if (this.notice) return this.notice.text;
    if (this.danger > 0.72) return 'The flag is exposed. Close on the carrier!';
    if (this.egg >= 0) return this.story ? 'Protect the flag until the egg meets the formation.' : 'Cover the flag until the egg is clear.';
    if (this.signal >= 0) return this.search > 0 ? 'Searching ' + towers[this.signal].name + '…' : 'Strike squad inbound. Protect the flag.';
    if (this.holder === -1) return 'First Wing can see the cloth. Pass in formation.';
    if (this.lure > this.time) return 'Keep the chase away from the flag.';
    if (this.focus >= 0 && !this.feints[this.focus]) return 'Approach ' + this.targeting + '. Watch the red pennants.';
    if (this.guardsBroke) return 'Where did the red pennants turn? Signal that watch.';
    return 'Feint at each watch until two guards turn together.';
  }

  markers(): Marker[] {
    if (this.rescue && !this.rescue.safe) return this.rescue.markers();
    const out: Marker[] = [];
    if (this.holder >= 0) out.push({ point: this.carrier, name: this.holderName, color: 'gold', active: true });
    else {
      const receiver = this.exchange();
      const m = this.escort[receiver ?? 0];
      out.push({ point: m, name: names[m.index], color: 'gold', active: true });
    }
    if (this.practice) return out;
    for (const [i, p] of towers.entries()) {
      if (this.signal !== -1 && i !== this.signal) continue;
      if (this.egg >= 0) continue;
      const focused = this.focus === i || this.signal === i;
      if (!focused && (aim(this.f, p) > 1.25 || !this.land.visible(this.f, p, 19))) continue;
      out.push({ point: p, name: p.name + (this.checked.has(i) ? ' · empty' : ''), color: this.signal === i ? 'blue' : 'pale', active: focused });
    }
    if (this.eggCarrier) out.push({ point: this.eggCarrier, name: 'Crystal egg', color: 'blue', active: true });
    for (const m of this.strike) if (m !== this.eggCarrier && this.signal >= 0 && distance(this.f, m) < 410) {
      out.push({ point: m, name: m.slot ? '' : 'Strike', color: 'blue' });
    }
    for (const m of this.rivals) {
      if (m.intent === 'break') continue;
      const d = distance(this.f, m);
      if ((m.intent === 'defend' && d < 590 || d < 178) && this.land.visible(this.f, m)) {
        out.push({ point: m, name: m.intent === 'defend' ? '↶' : '', color: 'red' });
      }
    }
    return out;
  }

  private exchange(range = 59) {
    const valid = (other: Wingman) => distance(this.f, other) <= range &&
      Math.abs(other.y - this.f.y) < 20 && Math.abs(wrap(other.yaw - this.f.yaw)) < 1.03 &&
      Math.abs(other.speed - this.f.speed) < 18 && this.land.visible(this.f, other);
    if (this.holder !== -1) return valid(this.escort[this.holder]) ? -1 : null;
    const nearest = this.escort.filter(valid).sort((a, b) => distance(this.f, a) - distance(this.f, b))[0];
    return nearest?.slot ?? null;
  }

  private relay(to: number, automatic: boolean) {
    const prev = this.holderName;
    if (to === -1) {
      this.heading = this.f.yaw;
      const leftToRight = this.escort.map(u => ({ slot: u.slot,
        dx: (u.x - this.f.x) * Math.cos(this.heading) + (u.z - this.f.z) * Math.sin(this.heading) }))
        .sort((a, b) => a.dx - b.dx);
      leftToRight.forEach(({ slot }, i) => { this.lanes[slot] = (leftToRight[1].dx > 0 ? [-1, 1, 2] : [-2, -1, 1])[i]; });
    }
    this.holder = to;
    this.changed = this.time;
    this.nextPass = this.time + 11.5 + 2 * Math.sin(this.time * 0.42);
    this.safeUntil = this.time + (automatic ? 1.85 : 4.5);
    this.lastEvent = prev + ' passed to ' + (to === -1 ? 'you' : this.holderName);
    if (!automatic) {
      this.passes++;
      this.danger = Math.max(0, this.danger - 0.47);
    } else this.danger *= 0.86;
    for (const u of this.rivals) {
      if (u.located && !this.sees(u)) u.lastSeen = this.time - 2;
      u.located = false;
    }
    this.chime('pass', this.carrier);
    this.say(this.holder < 0 ? 'You carry Fourth Wing. Break away or pass it on.' :
      names[this.carrier.index] + ' carries the flag.', 2.45);
  }

  // The instructor and the action use the same sightlines, reach and cooldowns.
  private inReach(u: Wingman) {
    const range = powerRange[this.f.index];
    return distance(this.f, u) < range && this.land.visible(this.f, u);
  }

  get powerReady() {
    if (this.power) return false;
    if (this.f.index === 1) return this.retrieval;
    if (powerRange[this.f.index]) return this.rivals.some(u => this.inReach(u));
    return true;
  }

  get clue() {
    // A previously visited decoy can still be in view after the guards turn.
    return this.guardsBroke && this.mark === this.hiding && this.signal < 0;
  }

  private usePower() {
    const i = this.f.index;
    if (this.power) return this.say('Recover for ' + this.power + ' s.');
    const { x, y, z } = this.carrier;
    let targets: Wingman[] = [];
    if (i === 1) {
      if (!this.retrieval) return this.say('Retrieval needs a clear path to the carrier within 90 m.');
      this.relay(-1, false);
    } else if (i === 2) {
      this.slow = this.time + 11;
      for (const u of this.rivals) if (distance(u, this.carrier) < 55) u.staggered = this.time + 4;
    }
    else if (i === 6 || i === 8) {
      this.veiled = this.time + (i === 6 ? 6 : 8);
      this.rivals.forEach(u => { u.located = false; u.lastSeen = -30; });
    } else if (i === 7 || i === 9) this.rally = this.time + 10;
    else if (i === 10) {
      this.spotted = this.time + 16;
      this.say('Farsight   Watch for the turn from farther out.', 3);
    } else {
      const range = powerRange[i];
      targets = this.rivals.filter(u => this.inReach(u));
      if (!targets.length) return this.say('Close to within ' + range + ' m of a pursuer.');
      for (const u of targets) u.staggered = this.time + (i === 5 ? 6 : 8);
      this.danger = Math.max(0, this.danger - 0.31);
    }
    this.cast = { at: this.time, from: { x, y, z }, targets };
    this.powerUntil = this.time + 22;
    this.chime(i === 0 ? 'call' : 'signal');
    if (i !== 10) this.say(skills[i][0] + '   ·   ' + skills[i][1], 3.8);
  }

  private interceptTarget() {
    const f = this.f;
    let opponent: Wingman | null = null;
    let best = 1e6;
    for (const u of this.rivals) {
      const d = distance(u, f);
      const canScreen = distance(u, this.carrier) < 58 && distance(f, this.carrier) < 72;
      if (u.staggered > this.time || d > 114 || (!canScreen && aim(f, u) > 0.91) || !this.land.visible(f, u)) continue;
      if (d < best) { opponent = u; best = d; }
    }
    return opponent;
  }

  private canDivert(r: Wingman) {
    return distance(r, this.f) < 222 && r.staggered <= this.time &&
      r.intent !== 'defend' && r.intent !== 'cut off' && this.land.visible(this.f, r);
  }

  get defense() {
    if (this.cooldown) return '';
    if (this.interceptTarget()) return 'intercept';
    return this.holder >= 0 && this.rivals.some(u => this.canDivert(u)) ? 'draw' : '';
  }

  private intercept() {
    if (this.cooldown) return this.say('Regroup for ' + this.cooldown + ' s.');
    const opponent = this.interceptTarget();
    if (opponent) {
      opponent.staggered = this.time + 8.4;
      this.danger = Math.max(0, this.danger - 0.35);
      this.safeUntil = this.time + 3.5;
      this.response = { at: this.time, intercepted: opponent };
      this.counters++;
      this.scatterUntil = this.time + 4.25;
      this.chime('hit', opponent);
      this.say(names[opponent.index] + ' broke off. The flag is clear.', 2.5);
    } else {
      const near = this.rivals.filter(r => this.canDivert(r));
      if (!near.length) return this.say('Move within 222 m of a flag hunter to draw them off.');
      for (const u of near) u.diverted = this.time + 8.2;
      this.response = { at: this.time };
      this.lure = this.time + 8.2;
      this.scatterUntil = this.time + 6;
      this.chime('call');
      this.say(this.holder === -1 ? 'They see your flag. Pass it now.' : 'They took the bait. Lead them away.', 2.9);
    }
  }

  command(command: Command) {
    if (this.result) return;
    const rescue = this.rescue;
    if (rescue && !rescue.safe && (rescue.phase !== 'approach' || command !== 'pass' && command !== 'strike')) {
      return rescue.command(command);
    }
    if (this.practice && (command !== 'pass' || this.passes >= 2)) return;
    if (command === 'target') {
      this.focus = (this.focus + 2) % 4 - 1;
      this.focusSince = this.time;
      return;
    }
    if (command === 'pass') {
      if (this.time - this.changed < 1.25) return this.say('Let the flag settle first.', 1.4);
      const to = this.exchange();
      if (to === null) return this.say('Match heading and height within 59 m. Keep the other rider in sight.');
      return this.relay(to, false);
    }
    if (command === 'strike') return this.intercept();
    if (command === 'power') return this.usePower();
    if (command !== 'signal' || this.egg >= 0) return;
    if (this.signal >= 0) return this.say('The strike squad is still searching ' + towers[this.signal].name + '.');
    if (this.mark < 0) return this.say('Face a visible watchtower within 395 m to signal it.');
    if (this.checked.has(this.mark)) return this.say('That watch has already been searched.');
    this.signal = this.mark;
    this.sent = this.time;
    this.chime('signal');
    this.search = 0;
    this.say('Signal sent   ·   Strike squad turning for ' + towers[this.signal].name + '.', 4, true);
  }

  pilot(control: Pilot) {
    if (this.rescue && !this.rescue.safe) return this.rescue.pilot(control);
    const f = this.f;
    if (!control.follow) return control;
    if (this.focus < 0) {
      if (this.holder === -1) {
        if (control.turn) this.heading = f.yaw;
        return follow(f, translate(f, this.heading, 94, 0, 118 - f.y), this.land, control);
      }
      const buddy = this.carrier;
      const side = (f.x - buddy.x) * Math.cos(buddy.yaw) + (f.z - buddy.z) * Math.sin(buddy.yaw);
      const goal = translate(buddy, buddy.yaw, 10, side > 0 ? 36 : -36, 2);
      return follow(f, goal, this.land, control, buddy.speed);
    }
    const p = towers[this.focus];
    const close = flat(f, p) < 110;
    const target = close ? orbit(p, 86, bearing(p, f) + 0.97, 34) : { ...p, y: p.y + 38 };
    return follow(f, target, this.land, control);
  }

  private sees(u: Wingman) {
    const carrier = this.carrier;
    const d = distance(u, carrier);
    const obscured = this.veiled > this.time || (this.time - this.changed < 0.92 && this.time > 1.5);
    return !obscured && d < (this.tactic === 1 ? 350 : 293) &&
      (d < 86 || Math.abs(wrap(bearing(u, carrier) - u.yaw)) < 1.95) && this.land.visible(u, carrier);
  }

  private scout(dt: number) {
    if (this.signal !== -1) { this.mark = -1; return; }
    const f = this.f;
    let best = 0.67;
    this.mark = -1;
    for (let i = 0; i < towers.length; i++) {
      const p = towers[i];
      const error = aim(f, p);
      const d = distance(f, p);
      const max = this.spotted > this.time ? 571 : 347;
      if (d > Math.max(max, 395) || error > 0.73 || !this.land.visible(f, p, 19)) continue;
      if (d < 395 && error < best) {
        this.mark = i;
        best = error;
      }
      if (d > max || error > 0.46 || this.feints[i] || this.time < 2.5) continue;
      if (this.focus >= 0 && this.focus !== i && aim(f, towers[this.focus]) < error) continue;
      if (this.lastIntel !== i) { this.lastIntel = i; this.claim = 0; }
      this.claim += dt;
      if (this.claim < 0.62) continue;
      this.feints[i] = true;
      if (i === this.hiding) {
        this.guardsBroke = true;
        this.turn = this.time;
        this.chime('danger');
        this.say('Two red pennants just turned back. Follow their line.', 5.5, true);
      } else this.say('No change. First Wing is still on the flag. Try another watch.', 3.5);
    }
    if (this.lastIntel >= 0 && this.mark !== this.lastIntel && this.spotted < this.time) this.claim = 0;
  }

  private formation(dt: number) {
    const t = this.time;
    const angle = Math.max(0, t - 8.5) * 0.139;
    const yaw = wrap(angle);
    const lead = t < 8.5 ? { x: 153, y: 114, z: 107 - 21 * t } :
      { x: 303 - 150 * Math.cos(angle), z: -71.5 - 150 * Math.sin(angle), y: 114 + 14 * Math.sin(angle * 2) };
    for (const u of this.escort) {
      const offset = u.slot === 0 ? 0 : u.slot === 1 ? -63 : 63;
      const escorting = this.holder === -1;
      const leadSlot = escorting ? -1 : this.holder;
      const pos = escorting ? translate(this.f, this.f.yaw, 23 - 17 * Math.abs(this.lanes[u.slot]), 42 * this.lanes[u.slot], 5) :
        translate(lead, yaw, leadSlot === u.slot ? 19 : -6, offset, 2 * u.slot + Math.sin(t * 0.8));
      const d = distance(u, pos);
      const pace = escorting ? this.f.speed : 20.85;
      const chase = clamp(pace + (d - 19) * 0.56, 13, 39);
      const stagger = escorting ? translate(pos, this.f.yaw, 16) : translate(pos, yaw, 18);
      steer(u, stagger, dt, this.land, chase);
      u.intent = u.slot === leadSlot ? 'carry' : 'screen';
    }
    const lookout = this.units.find(u => u.role === 'lookout');
    if (!this.rescue && lookout) steer(lookout, orbit(lead, 105, 1.18 + t * 0.17, 21), dt, this.land, 31);
    if (t < this.nextPass || this.holder < 0) return;
    const receiver = this.escort.filter(u => u !== this.carrier && distance(u, this.carrier) < 66 &&
      Math.abs(wrap(u.yaw - this.carrier.yaw)) < 1.08 && this.land.visible(this.carrier, u))
      .sort((a, b) => this.airspace(b) - this.airspace(a))[0];
    if (receiver) this.relay(receiver.slot, true);
  }

  private airspace(p: Body) {
    return Math.min(...this.rivals.map(u => distance(u, p)));
  }

  private pursuit(dt: number) {
    let contact = 0;
    const c = this.carrier;
    const t = this.time;
    const scan = this.scan <= t;
    if (scan) this.scan = t + 0.17;
    for (const u of this.rivals) {
      if (u === this.rescue?.jack) continue;
      if (scan) u.located = this.sees(u);
      if (u.located) {
        u.lastSeen = t;
        Object.assign(u.memory, { x: c.x, y: c.y, z: c.z });
      }
      const side = u.slot ? -1 : 1;
      const d = distance(u, c);
      let goal: Point, speed = 32;
      const counter = this.rescue?.safe && u.role === 'guard' && (u.slot === 0 || this.egg >= 0);
      const focus = this.guardsBroke && u.role === 'guard' && !counter;
      if (u.staggered > t && !focus) {
        u.intent = 'break';
        goal = translate(c, c.yaw, -39, 115 * side, 28);
      } else if (focus) {
        u.intent = 'defend';
        const tower = towers[this.hiding];
        const returning = t - this.turn < 1.5;
        goal = returning ? translate(u, bearing(u, tower), 34, 31 * side, 4 - 11 * u.slot) :
          orbit(tower, 44, this.routeAngle + t * 0.55 + PI * u.slot, 8 + 12 * u.slot);
        speed = returning ? 30 : 38;
      } else if (u.diverted > t && this.holder >= 0) {
        u.intent = 'bait';
        this.drew = true;
        goal = translate(this.f, this.f.yaw, 15, side * 11);
        speed = 33.5;
      } else if (u.role === 'guard' && (t < 7 || this.focus >= 0 && distance(this.f, towers[this.focus]) < 616 &&
          !this.feints[this.focus] && this.land.visible(this.f, towers[this.focus], 19))) {
        u.intent = 'cut off';
        const dir = this.focus < 0 ? this.f.yaw : bearing(this.f, towers[this.focus]);
        goal = translate(this.f, dir, 122 + 17 * u.slot, -side * 39, 6 + u.slot * 5);
        speed = t < 6 ? 23 : 44;
      } else if (u.located) {
        u.intent = 'pursue';
        const cutter = (u.slot === 0) !== (this.tactic === 1);
        const lead = cutter && d > 80 ? clamp(d / 2.5, 20, 96) : 12;
        goal = translate(c, c.yaw, lead, side * (d > 70 ? 34 : 21), u.role === 'guard' ? 13 : -6);
        speed = d < 34 ? clamp(c.speed + 3, 16, 38) : 32.7 + this.tactic;
        if (d < 45 && Math.abs(c.y - u.y) < 21 && this.land.visible(u, c)) contact++;
      } else if (t - u.lastSeen < 4.5) {
        u.intent = 'search';
        goal = translate(u.memory, u.yaw, 20 * (t - u.lastSeen), side * 19);
      } else {
        u.intent = 'sweep';
        goal = counter ? translate(this.escort[0], this.escort[0].yaw, 57, side * 36, 9) :
          orbit({ x: 238, y: 134, z: -72 }, 184, t * 0.13 + side * 1.2 + (u.role === 'guard' ? 0 : 2.4), 6);
        if (counter) speed = 41;
      }
      steer(u, goal, dt, this.land, speed * (t < this.slow ? 0.4 : 1), 1.16);
    }
    if (!this.lastCount && contact && this.callUntil < t) {
      this.chime('danger', c);
      this.callUntil = t + 5.1;
    }
    this.lastCount = contact;
    const protectedByPlayer = this.holder >= 0 && distance(this.f, c) < 87 && this.land.visible(this.f, c);
    const pursuit = this.rescue?.safe ? 0.069 : 0.034;
    const perSecond = contact ? pursuit + 0.012 * (contact - 1) : -0.013;
    const relief = this.rescue && !this.rescue.safe ? 0.29 : 1;
    const protection = (protectedByPlayer ? 0.41 : 1) * (t < this.rally ? 0.15 : relief);
    this.danger = clamp(this.danger + dt * (t < this.safeUntil ? -0.012 : perSecond * protection));
    if (this.danger >= 1) this.result = { won: false, title: 'Flag captured',
      event: 'First Wing boxed in ' + (this.holder < 0 ? 'your dragon' : this.holderName) + ' at ' + Math.floor(t) + ' s.',
      detail: 'Return before the red bar fills. Intercept a rider in the chase or pass the flag in formation.' };
  }

  private raid(dt: number) {
    const t = this.time;
    const target = towers[this.signal];
    for (const u of this.strike) {
      const side = u.slot ? -1 : 1;
      const angle = t * 0.167 + 0.37 * u.slot + this.routeAngle;
      let goal = orbit({ x: 121, y: 129, z: -248 }, 156, angle, 8 * u.slot);
      u.intent = 'sweep';
      if (this.egg >= 0) {
        goal = translate(this.carrier, this.carrier.yaw, 57, 37 * side, 19);
        u.intent = 'return';
      } else if (target) {
        goal = orbit(target, u.slot ? 54 : 31, t * 0.63 + PI * u.slot, u.slot ? 29 : 12);
        u.intent = 'raid';
      }
      steer(u, goal, dt, this.land, target ? 34.6 : 26.5, 1.32);
    }
    const courier = this.eggCarrier;
    if (!target) return;
    if (courier) {
      const home = !this.story || (distance(courier, this.carrier) < 110 && this.land.visible(courier, this.carrier));
      if (this.time - this.takenAt > 3.5 && flat(courier, target) > 91 && home && !this.result) {
        this.result = { won: true, title: 'Fourth Wing prevails',
          event: names[courier.index] + (this.story ? ' brought the crystal egg back from ' + target.name + '. ' :
            ' cleared ' + target.name + ' with the crystal egg. ') +
            (this.holder === -1 ? 'You held the flag.' : this.holderName + ' kept the flag.'),
          detail: this.story ? 'Liam is alive. Jack disappeared under the stone. The cheers sound far away.' :
            'Both objectives are secure. Fourth Wing takes the field.' };
      }
      return;
    }
    if (this.story && this.signal === this.hiding && !this.rescue?.safe) {
      if (!this.rescue && t > this.sent + 2.85) this.startRescue();
      return;
    }
    const near = this.strike.filter(u => distance(u, target) < 88 && this.land.visible(u, target, 18));
    if (near.length === 0) return;
    this.search += dt * (near.length === 1 ? 0.54 : 1);
    if (this.search < 3.6) return;
    if (this.signal !== this.hiding) {
      this.say(target.name + ' is empty. Find the guards’ turn and send a new signal.', 5, true);
      this.chime('horn');
      this.checked.add(this.signal);
      this.signal = -1;
      this.search = 0;
      return;
    }
    this.egg = near[0].slot;
    this.takenAt = this.time;
    this.chime('egg', near[0]);
    this.say(names[near[0].index] + (this.story ? '   “I have the egg. Keep the flag moving!”' :
      ' has the egg. Hold the flag until they clear the tower.'), 5, true);
  }

  tick(dt: number) {
    if (this.result) return;
    if (this.drill || dt === 0) return;
    this.time += dt;
    if (this.notice && this.notice.until <= this.time) this.notice = null;
    if (this.practice) {
      this.formation(dt);
      if (this.passes === 2 && this.time - this.changed > 1.17) {
        this.result = { won: true, title: 'Flag relayed', event: this.lastEvent + '.',
          detail: 'You kept the two riders in sight through both exchanges. Use those passes to break a pursuit.' };
      } else if (this.time >= 35 && this.passes < 2) {
        this.result = { won: false, title: 'Formation lost', event: 'The flag never completed its return pass.',
          detail: 'Follow the carrier. Match their heading and height before each handoff.' };
      }
      return;
    }
    this.scout(dt);
    this.formation(dt);
    this.pursuit(dt);
    if (this.result) return;
    this.raid(dt);
    if (this.rescue?.safe && !this.regroup) {
      this.regroup = true;
      this.say('The guards are turning on our flag. Rejoin the formation!', 3.4, true);
      this.chime('danger', this.carrier);
    }
    for (let i = 0; i < this.units.length; i++) {
      const u = this.units[i];
      if (!u.visible || u === this.rescue?.liam || u === this.rescue?.jack) continue;
      for (let j = 0; j < i; j++) {
        const other = this.units[j];
        if (other.visible) separate(u, other, dt, this.land, u.slot ? 1 : -1);
      }
      separate(u, this.f, dt, this.land);
    }
    if (this.time >= duration && !this.result) this.result = { won: false, title: 'Time called',
      event: 'The final horn sounded before the strike squad cleared the tower.',
      detail: 'Feint toward each watch. Look for the two guards that turn together, then relay their destination.' };
  }
}
