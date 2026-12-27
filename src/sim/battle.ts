import { formation } from './border';
import { clamp, ease, mix, PI, type Point } from './course';
import { aim, forward, type Command, type Flight, type Pilot } from './flight';
import { bearing, distance, flat, type Ground, translate } from './land';
import { type Chime, type Marker } from './match';
import { follow, orbit, random, separate, spawn, steer, type Body } from './navigation';
import { outpost } from './posts';
import type { Result } from './play';
import { escape, mine, roadLength, sites, town } from './town';

export const locations = ['Clock tower', 'Foundry', 'Mill', 'Mine head'];
const owners = [0, 0, 1, 1, 2, 2, 3];
const here = (p: Point) => ({ x: p.x, y: p.y, z: p.z });
const targets = sites.map(p => ({ ...p, y: p.y + 2.3 }));
export const lastCharge = 7;

function brood(i: number, owner: number, angle: number) {
  const p = orbit(town, 163 + i * 8, angle, 94 + 17 * Math.cos(i * 2.36));
  return { ...spawn(i, p, bearing(p, town), 22), owner, group: i % 3, fall: -1, dropSpeed: 0, grounded: false,
    lure: 0, scatter: 0, attack: 0, next: 7.4 + i * 1.06, breakOff: p, blast: p };
}
export type Wyvern = ReturnType<typeof brood>;

export class Battle {
  time = 0;
  selected = 0;
  result: Result | null = null;
  readonly ages = [-1, -1, -1, -1];
  readonly progress = [0.232, 0.119, 0.006];
  readonly wounds = [0, 0, 0];
  readonly riders;
  readonly fliers;
  readonly wyverns: Wyvern[];
  private phase: number;
  private chargeAt = 0;
  private callAt = 0;
  private lureAt = 0;
  private breathAt = -10;
  private dagger = true;
  private endTime = -1;
  private notice = '';
  private expires = -1;
  private veer?: Point;
  private duel?: Wyvern;
  private duelPoint?: Point;
  private duelStart = -1;
  private cameraAt = -1;
  private lastHurt = -1;
  private escaped = false;
  firstDrop?: Wyvern;
  bondBroken = -1;
  deaths = 0;
  drawn = 0;
  heat = 0;
  kills = 0;
  lightning = -1;
  origin: Point = town;
  impact: Point = town;
  fire: Point = town;
  frozen = 0;
  arc = { x: 0, y: 0 };
  ambush?: { agent: Body; target: number; age: number; from?: Point; xaden: boolean };

  constructor(readonly f: Flight, readonly land: Ground, seed: number, readonly chime: Chime) {
    const roll = random(seed);
    this.phase = roll() * 2 * PI;
    const p = { x: outpost.x + 22, z: outpost.z + 63, y: 131 };
    const yaw = bearing(p, sites[0]);
    Object.assign(f, p, { yaw, pitch: -0.23, clearance: p.y - land.top(p.x, p.z) });
    this.riders = formation.map((index, i) => {
      const start = i < 2 ? translate(f, yaw, 32 + 25 * i, i ? 34 : -37, -6 - 14 * i) :
        orbit(town, 137 + 7 * i, 1.3 * i, 125);
      return spawn(index, start, bearing(start, town));
    });
    this.fliers = [0, 1, 2].map(i => {
      const start = i === 0 ? translate(f, yaw, 45, 17, -7) : orbit(town, 96, 1.5 + i * 2.2, 110);
      return spawn(i, start, bearing(start, town));
    });
    this.wyverns = owners.map((owner, i) => brood(i, owner, this.phase + 2 * PI * (i + 0.27 * roll()) / owners.length));
    this.chime('horn');
  }

  get target() { return targets[this.selected] ?? mine; }
  get alive() { return 4 - this.kills; }
  get saved() { return this.progress.filter(p => p === 1).length; }
  get threat() { return Math.max(0, ...this.wounds.map((w, i) => this.progress[i] >= 0 && this.progress[i] < 1 ? w : 0)); }
  get called() { return this.wyverns.filter(u => u.fall < 0 && u.lure > this.time).length; }
  get charge() { return Math.max(0, Math.ceil(this.chargeAt - this.time)); }
  get breath() { return this.time - this.breathAt; }
  get cooldown() { return Math.max(0, Math.ceil(2.75 - this.breath)); }
  get lure() { return Math.max(0, Math.ceil(this.lureAt - this.time)); }
  get locked() {
    return this.alive > 0 && distance(this.f, this.target) <= 202 && aim(this.f, this.target) < 0.68 &&
      this.land.visible(this.f, this.target, 3);
  }
  get canBlade() {
    return !this.ambush && this.time >= this.callAt && (this.alive === 1 || (this.alive >= 3 && this.dagger)) &&
      distance(this.f, this.target) < 246 && this.land.visible(this.f, this.target);
  }
  get canCast() {
    return this.locked && !this.ambush && this.alive > 1 && !this.charge && (this.alive !== 2 || this.bondBroken >= 0);
  }
  get acceptsCommands() {
    return !this.result && !!this.alive && (this.lightning < 0 || this.lightning >= 0.52) && !this.mourning && !this.witness;
  }
  get canDraw() {
    return this.acceptsCommands && !this.stopped && !this.lure && this.wyverns.some(w => this.drawTarget(w));
  }
  get canHit() {
    return this.acceptsCommands && !this.stopped && !this.cooldown && this.wyverns.some(w => this.fireTarget(w));
  }
  get stopped() { return this.frozen > 0; }
  get centered() { return Math.hypot(this.arc.x, this.arc.y) < 0.245; }
  get crossing() {
    return !this.alive && this.progress.every(p => p < 0 || p >= 0.78) && this.ages.every(a => a > 2.32);
  }
  get witness() { return this.cameraAt >= 0 && this.time - this.cameraAt > 0.41 && this.time - this.cameraAt < 2.54; }
  get mourning() { return this.bondBroken >= 0 && this.bondBroken < 2.22; }
  get duelAge() { return this.duelStart < 0 ? -1 : this.time - this.duelStart; }
  get rate() { return this.stopped ? 0 : this.witness || this.mourning ? 0.73 : 1; }
  get airborne() { return !(this.stopped || this.witness || this.mourning || this.crossing); }
  get callout() {
    if (this.stopped) return 'Andarna   “One thread. Pull it toward the light.”';
    if (this.mourning) return 'Liam   “I’ve got your left, Violet.”';
    if (this.witness) return 'Violet   “They’re falling! The venin was keeping them alive.”';
    if (this.crossing && !this.escaped) return 'Garrick   “Keep moving. All the way into the mine.”';
    if (this.time < this.expires) return this.notice;
    if (this.ambush) return this.ambush.xaden ? 'Sgaeyl is diving. Cover Xaden.' : 'A flier is moving in with an alloy blade.';
    if (this.alive === 0) return 'The sky is clear. Cover the last crossing.';
    if (this.time < 4.4) return 'Liam   “Three on the roofs. One at the clock tower.”';
    if (this.heat > 0.53) return 'Break away! Bank hard or use fire to shake the pursuit.';
    if (this.threat > 0.68) return 'Flier   “They’re burning the road! Pull them off us!”';
    if (this.alive === 1) return 'Tairn   “You’re burning out. Give the last one to Xaden.”';
    if (this.alive === 2 && this.bondBroken < 0) return 'Tairn   “One’s coming from above!”';
    if (this.alive === 2) return 'Andarna   “I stayed. I can hold them still for you.”';
    if (this.called) return 'Lead them away from the bridge. Keep your speed up.';
    return 'Garrick and Bodhi have the mine open. Keep the road clear.';
  }

  markers(): Marker[] {
    if (!this.airborne) return [];
    const marks: Marker[] = [];
    if (this.alive) marks.push({ point: this.target, name: locations[this.selected], color: this.locked ? 'gold' : 'red', active: true });
    marks.push({ point: mine, name: 'Mine', color: 'blue', active: !this.alive });
    const risk = this.wounds.findIndex(w => this.threat > 0.25 && w === this.threat);
    if (risk !== -1 && this.progress[risk] >= 0 && this.progress[risk] < 1) {
      marks.push({ point: escape(this.progress[risk]), name: 'Road', color: 'gold' });
    }
    return marks;
  }

  private say(line: string, seconds = 3.5) {
    this.notice = line;
    this.expires = this.time + seconds;
  }

  private next() {
    if (!this.alive) {
      this.selected = -1;
      return;
    }
    do this.selected = (this.selected + 1) % 4;
    while (this.ages[this.selected] >= 0);
    this.veer = undefined;
  }

  private drawTarget(w: Wyvern) {
    return w.fall < 0 && w !== this.duel && w.lure <= this.time &&
      distance(w, this.f) < 221 && this.land.visible(w, this.f);
  }

  private lurePursuit() {
    if (this.lure) return this.say('Tairn needs another breath.', 1.6);
    const candidates = this.wyverns.filter(w => this.drawTarget(w));
    candidates.sort((a, b) => this.wounds[b.group] - this.wounds[a.group] || distance(a, this.f) - distance(b, this.f));
    if (!candidates.length) return this.say('Get within 220 m of a wyvern to draw it away.', 2.4);
    for (const w of candidates.slice(0, 3)) {
      w.lure = this.time + 9.4;
      w.attack = 0;
      w.scatter = 0;
      this.drawn++;
    }
    this.lureAt = this.time + 6.4;
    this.chime('call');
    this.say('You have their attention. Lead them away from the road.', 2.7);
  }

  private fireTarget(w: Wyvern) {
    const f = this.f;
    return w.fall < 0 && w !== this.duel && distance(f, w) < 140 &&
      (aim(f, w) < 0.77 || distance(f, w) < 32) && this.land.visible(f, w);
  }

  private breathe() {
    if (this.cooldown) return;
    const f = this.f, v = forward(f);
    this.breathAt = this.time;
    this.chime('fire');
    this.fire = { x: f.x + v.x * 96, y: f.y + v.y * 96, z: f.z + v.z * 96 };
    const targets = this.wyverns.filter(w => this.fireTarget(w));
    for (const w of targets) {
      if (aim(f, w) < 0.72) this.fire = here(w);
      w.attack = w.lure = 0;
      w.scatter = this.time + 6.8;
      w.breakOff = translate(w, bearing(town, w), 190, w.index % 2 ? -50 : 50, 69);
    }
    if (this.locked && distance(f, this.target) < 147 && !targets.length) {
      this.fire = this.target;
      this.say('The venin walked through dragonfire. Use lightning or an alloy blade.');
    } else if (targets.length) this.say('The wyverns broke away. The road has a moment.', 2.4);
  }

  private blade() {
    if (this.ambush) return;
    if (!this.canBlade) {
      if (this.alive === 2 && this.bondBroken < 0) return;
      if (this.alive === 2) return this.say('The next strike has to be yours. Call Andarna.', 2.7);
      if (!this.dagger && this.alive > 1) return this.say('The fliers are out of blades. Use lightning.', 2.4);
      return this.say('The signal needs a clear sightline within 245 m.', 2.5);
    }
    const xaden = this.alive === 1;
    const agent = xaden ? this.riders[0] :
      this.fliers.reduce((a, b) => distance(a, this.target) < distance(b, this.target) ? a : b);
    this.ambush = { agent, target: this.selected, age: 0, xaden };
    this.chime('signal');
    this.say(xaden ? 'Xaden   “Lower the shadows on my mark.”' : 'Flier   “I see your signal. Hold them off.”');
  }

  private strike() {
    this.origin = here(this.f);
    this.impact = this.target;
    this.lightning = 0;
    this.chargeAt = this.time + 10;
    this.chime('lightning');
    this.kill(this.selected);
  }

  private kill(index: number) {
    if (this.ages[index] >= 0) return;
    this.ages[index] = 0;
    this.kills++;
    this.chime('venin', targets[index]);
    for (const w of this.wyverns) if (w.owner === index && w.fall < 0) {
      w.fall = w.attack = w.lure = 0;
      if (!this.firstDrop) {
        this.firstDrop = w;
        this.cameraAt = this.time;
      }
    }
    if (this.kills === 1) this.say('Take down the venin to break their hold on the wyverns.', 4.8);
    if (this.kills === 2) this.startDuel();
    if (this.kills === 3) this.say('Violet   “Xaden, there’s one left. Watch my signal.”');
    if (this.kills === 4) this.say('The last blade struck. Watch the sky.', 3.7);
    if (index === this.selected) this.next();
    this.checkRoad();
  }

  command(c: Command) {
    if (!this.acceptsCommands) return;
    if (this.stopped) {
      if (c !== 'strike' && c !== 'power') return;
      this.frozen = 0;
      if (this.centered) this.strike();
      else this.missed();
      return;
    }
    if (c === 'target' && !this.ambush) return this.next();
    if (c === 'pass') return this.lurePursuit();
    if (c === 'strike') return this.breathe();
    if (c === 'signal') return this.blade();
    if (c !== 'power' || this.ambush) return;
    if (this.alive === 1) return this.say('Signal Xaden. Another bolt would burn you out.');
    if (this.charge) return this.say('Let the charge build again.', 1.8);
    if (!this.locked) return this.say('Face the marked roof inside 202 m. Wait for the gold signal.', 2.3);
    if (this.alive > 2) return this.strike();
    if (this.bondBroken < 0) return;
    this.frozen = lastCharge;
    this.arc = { x: -0.68, y: 0.05 };
    this.chime('stop');
  }

  private missed() {
    this.chime('danger');
    this.say('The bolt went wide. Guide the fork into the circle and strike again.');
    this.chargeAt = this.time + 3;
  }

  pilot(input: Pilot) {
    if (!input.follow || !this.airborne) return input;
    const f = this.f, p = this.target;
    if (!this.alive) {
      const road = escape(0.65);
      return follow(f, orbit(road, 78, bearing(road, f) + 1.27, 81), this.land, input);
    }
    // Fly a pass across the roof. Extend beyond it to get enough room for
    // the next bank, even if the player changed targets over the square.
    if (!this.veer && flat(f, p) < 45) this.veer = translate(f, f.yaw, 138, 34, 33);
    if (this.veer && (flat(f, p) > 116 || flat(f, this.veer) < 32)) this.veer = undefined;
    const point = this.veer ? { ...this.veer, y: Math.max(42, this.veer.y) } : { ...p, y: p.y + 24 };
    const steer = follow(f, point, this.land, input);
    const floor = Math.max(-5, this.land.top(f.x, f.z, 4) + 19);
    if (!input.lift && f.y + f.climb * 1.24 < floor) steer.lift = Math.max(steer.lift, 0.48);
    return steer;
  }

  private startDuel() {
    const liam = this.riders[1];
    const remaining = this.wyverns.filter(w => w.fall < 0 && this.wyverns.some(u => u !== w && u.owner === w.owner));
    this.duel = remaining.reduce((a, b) => distance(a, liam) < distance(b, liam) ? a : b);
    this.duel.attack = 0;
    this.duelStart = this.time;
    this.duelPoint = translate(this.f, this.f.yaw, 57, -19, 7);
    this.duelPoint.y = Math.max(this.duelPoint.y, this.land.top(this.duelPoint.x, this.duelPoint.z, 8) + 51, 54);
    this.say('Tairn   “Above you! Deigh is turning to meet it.”', 4);
  }

  private duelMove(agent: Body, dt: number) {
    const p = this.duelPoint!;
    const remaining = 4.7 - this.duelAge;
    const lead = agent === this.duel;
    const dest = { ...p, y: p.y + (lead ? 1 : 0) };
    steer(agent, dest, dt, this.land, clamp(distance(agent, dest) / Math.max(remaining, 0.1), 19, 55), 1.68);
    const w = clamp(dt / Math.max(dt, remaining)) * ease((this.duelAge - 2.39) / 1.76);
    for (const k of ['x', 'y', 'z'] as const) agent[k] = mix(agent[k], dest[k], w);
  }

  private drop(w: Wyvern, dt: number) {
    w.fall += dt;
    if (w.grounded) return;
    w.dropSpeed += dt * 18.8;
    w.pitch = mix(w.pitch, -1.28, dt * 1.74);
    w.roll += dt * (w.index % 2 ? -1.51 : 1.3);
    w.y -= w.dropSpeed * dt;
    w.x += Math.sin(w.yaw) * w.speed * dt * 0.52;
    w.z -= Math.cos(w.yaw) * w.speed * dt * 0.52;
    if (w.y < this.land.top(w.x, w.z) - 2) {
      w.grounded = true;
      this.chime('hit', w);
    }
  }

  private attack(w: Wyvern, dt: number, road: Point[]) {
    const t = this.time;
    if (w.fall >= 0) return this.drop(w, dt);
    if (w === this.duel) return this.duelMove(w, dt);
    w.attack = Math.max(0, w.attack - dt);
    let dest: Point;
    if (w.scatter > t) dest = w.breakOff;
    else if (w.lure > t) {
      dest = translate(this.f, this.f.yaw, -11, (w.index % 2 ? 1 : -1) * 9, 2);
      const d = distance(w, this.f);
      if (d < 49 && t > w.next && this.land.visible(w, this.f)) {
        w.next = t + 3.6;
        w.blast = this.f;
        w.attack = 0.83;
        if (this.f.speed < 34 && Math.abs(this.f.roll) < 0.84 && this.lastHurt < t) {
          this.heat += 0.24;
          this.lastHurt = t + 1.8;
          this.chime('hit', w);
        } else this.chime('fire', w);
      }
    } else {
      const group = w.group;
      if (this.progress[group] < 0 || this.progress[group] === 1) {
        const j = this.progress.findIndex(v => v >= 0 && v < 1);
        if (j >= 0) w.group = j;
      }
      const p = road[w.group];
      const high = t < w.next - 3.2;
      const a = t * (w.index % 2 ? 0.47 : -0.51) + w.index * 2.146 + this.phase;
      dest = orbit(p, high ? 85 : 33, a, high ? 104 : 59 + w.index * 2);
      if (t > w.next && distance(w, p) < 123 && this.land.visible(w, p, 6) && !this.escaped) {
        w.blast = here(p);
        w.attack = 0.92;
        w.next = t + 6.3 + 0.44 * (w.index % 3);
        this.wounds[w.group] += 0.164;
        this.chime('fire', w);
      }
    }
    steer(w, dest, dt, this.land, w.lure > t ? 39 : 32, 1.39);
    separate(w, this.f, dt, this.land, -1);
    for (let i = 0; i < w.index; i++) if (this.wyverns[i].fall < 0) separate(w, this.wyverns[i], dt, this.land);
  }

  private escorts(dt: number) {
    const t = this.time;
    const order = this.ambush;
    const relief = (unit: Body) => {
      if (!order || order.agent !== unit) return false;
      const target = targets[order.target];
      order.age += dt;
      if (!order.from) {
        steer(unit, { ...target, y: target.y + 14 }, dt, this.land, 46, 1.42);
        if (distance(unit, target) <= 47 && this.land.visible(unit, target)) {
          order.from = here(unit);
          order.age = 0;
          this.chime('pass', unit);
        } else if (order.age >= 11) {
          this.ambush = undefined;
          this.say('The approach was blocked. Signal the roof again.');
        }
      } else {
        steer(unit, translate(unit, unit.yaw, 80, 21, 63), dt, this.land, 30);
        if (order.age >= 0.61) {
          if (!order.xaden) this.dagger = false;
          this.callAt = this.time + 4;
          this.ambush = undefined;
          this.kill(order.target);
        }
      }
      return true;
    };
    for (const [i, u] of this.riders.entries()) {
      if (relief(u)) continue;
      if (i === 1 && this.duel) {
        if (this.bondBroken < 0) this.duelMove(u, dt);
        else {
          const age = this.bondBroken;
          u.roll = -0.7 - age * 0.87;
          u.pitch = -ease(age / 1.54) * 1.42;
          u.y -= 18.6 * age * dt;
          u.x += Math.sin(u.yaw) * 20 * dt;
          u.z -= Math.cos(u.yaw) * 20 * dt;
        }
        continue;
      }
      const guard = i >= 3;
      const dest = i === 1 ? translate(this.f, this.f.yaw, 38, 31, 8) :
        orbit(guard ? mine : town, guard ? 77 : 151, t * (guard ? 0.38 : -0.25) + 2.84 * i, 96 + 14 * (i % 4));
      steer(u, dest, dt, this.land, guard ? 26 : 33);
      separate(u, this.f, dt, this.land);
      for (let j = 0; j < i; j++) if (j !== 1 || this.bondBroken < 0) separate(u, this.riders[j], dt, this.land);
    }
    for (const [i, u] of this.fliers.entries()) {
      if (relief(u)) continue;
      const prey = this.wyverns.find(w => w.group === i && w.fall < 0 && w.lure <= t && w.scatter <= t && w !== this.duel);
      const dest = prey ? translate(prey, prey.yaw, 10, 9, 7) : orbit(town, 95, t * 0.33 + 2.12 * i, 112);
      steer(u, dest, dt, this.land, 36, 1.68);
      if (prey && distance(prey, u) < 22 && t > 9 && (t + 4 * i) % 14 < 3.1) {
        prey.scatter = t + 3.5;
        prey.breakOff = orbit(town, 144, 1 + i, 124);
      }
      separate(u, this.f, dt, this.land);
    }
  }

  private checkRoad() {
    this.escaped = this.progress.every(p => p < 0 || p === 1);
    if (!this.alive && this.escaped && this.endTime === -1) this.endTime = this.time;
  }

  private evacuation(dt: number) {
    const road = this.progress.map(escape);
    for (const w of this.wyverns) this.attack(w, dt, road);
    for (let i = 0; i < 3; i++) {
      if (this.progress[i] < 0 || this.progress[i] === 1) continue;
      const cover = distance(road[i], this.f) < 134;
      if (this.wounds[i] >= 1) {
        this.deaths++;
        this.progress[i] = -1;
        this.say('A column was caught on the road. Protect the survivors.');
        this.chime('loss', road[i]);
        continue;
      }
      const threat = this.wyverns.filter(w => w.fall < 0 && w.group === i && w !== this.duel &&
        w.lure <= this.time && w.scatter <= this.time && distance(w, road[i]) < 132).length;
      const speed = this.alive ? 3.54 + (cover ? 1.41 : 0) - threat * 0.39 : (this.crossing ? 5.72 : cover ? 8.21 : 4.49);
      if (threat) this.wounds[i] += dt * threat * (cover ? 0.0025 : 0.0085);
      else this.wounds[i] = Math.max(0, this.wounds[i] - dt * (cover ? 0.04 : 0.016));
      this.progress[i] = clamp(this.progress[i] + speed * dt / roadLength);
      if (this.progress[i] === 1) {
        this.say('Another column is inside. ' + this.saved + ' of 3 through the gate.');
        this.chime('signal', mine);
      }
    }
    this.checkRoad();
    if (this.deaths >= 2 || this.heat >= 1) {
      this.result = this.heat >= 1 ? { won: false, title: 'Overwhelmed',
        event: 'The wyverns caught Tairn in the open.', detail: 'After drawing them away, bank, surge or use fire to shake pursuit.' } :
        { won: false, title: 'The road fell', event: 'Two columns were caught before they could reach the mine.',
          detail: 'Draw off the hunters and stay low over the road. Kill a venin to bring down the wyverns tied to it.' };
    } else if (this.endTime >= 0 && this.time > this.endTime + 2.17) {
      this.result = { won: true, title: 'The cost of Resson',
        event: this.saved === 3 ? 'Every column made it to the mine. The last wyvern fell as Xaden struck.' :
          'Two columns reached the mine. The survivors carry the names of the third.',
        detail: 'There will be no score for this flight. Deigh fell defending you, and Liam went with him. At first light, you leave a space in the formation.' };
    }
  }

  tick(dt: number, input: Pilot) {
    if (this.stopped) {
      this.frozen = Math.max(0, this.frozen - dt);
      this.arc.x = clamp(this.arc.x + input.turn * dt * 0.95, -1, 1);
      this.arc.y = clamp(this.arc.y - input.lift * dt * 0.95, -1, 1);
      if (!this.frozen) this.missed();
      return;
    }
    dt *= this.rate;
    this.time += dt;
    if (this.lightning >= 0) this.lightning += dt;
    if (this.bondBroken >= 0) this.bondBroken += dt;
    for (let i = 0; i < 4; i++) if (this.ages[i] >= 0) this.ages[i] += dt;
    if (this.duel && this.bondBroken < 0 && this.duelAge >= 4.7) {
      this.bondBroken = 0;
      this.duel.fall = 0;
      this.chime('hit');
      this.chime('fall', this.riders[1]);
      this.say('Tairn   “Deigh is gone. I can’t feel Liam.”', 6.2);
    }
    this.heat = Math.max(0, this.heat - dt * (this.called ? 0.015 : 0.095));
    this.escorts(dt);
    this.evacuation(dt);
  }
}
