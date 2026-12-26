import { bondFor } from '../drake/bonds';
import { landing } from '../scene/field';
import type { Bird, Stance } from '../scene/flock';
import { clamp, ease, mix, PI, TAU, wrap, type Point } from './course';
import { advance, forward, STEP, type Flight, type Pilot } from './flight';
import { flat, type Ground } from './land';

type Phase = 'flight' | 'approach' | 'flare' | 'grounded' | 'takeoff' | 'go-around';

// The open air east of the field leaves room for a left-hand circuit.
// Leave it on the northwest tangent, facing the gap behind the stones.
const centre = { x: 31, y: 91, z: -93 };
const radius = 44,
  range = 365,
  brakeRange = 140,
  orbitSpeed = 0.84;
// The dressed stone sits 8 to 14 mm above the summit datum.
const floor = landing.y + 0.012;

// The west ridge can rise faster than a dragon can climb. Begin the
// crossing above its tree line, even when circling away from the crest.
function crossing({ x, z }: Point) {
  return 158 - 0.75 * Math.hypot(Math.max(0, -x - 192, x + 119), Math.max(0, -z - 151, z - 78));
}

// Cubic interpolation with specified velocities at both ends.
function at(a: number, b: number, v: number, w: number, u: number, duration: number) {
  return mix(a, b, ease(u)) + duration * u * (1 - u) * ((1 - u) * v - u * w);
}
function rate(a: number, b: number, v: number, w: number, u: number, duration: number) {
  return ((b - a) * 6 * u * (1 - u)) / duration + v * (1 - u) * (1 - 3 * u) + w * u * (3 * u - 2);
}

export class Landing {
  readonly target = { ...landing };
  readonly focus: Point = { ...landing };
  phase: Phase = 'flight';
  stance?: Stance;
  dust = -1;
  fold = 0;
  framing = 0;

  private elapsed = 0;
  private braking = 0;
  private pending = false;
  private duration = 0;
  private from: Flight;
  private velocity: Point = { x: 0, y: 0, z: 0 };
  private lastBeat = 0;
  private startFold = 0;
  private startFraming = 0;
  private startFly = 1;
  private startJaw = 0;
  private orbit = 0;
  private readonly restY: number;

  constructor(
    readonly f: Flight,
    readonly land: Ground
  ) {
    this.from = { ...f };
    this.restY = floor + 3.38 * bondFor(f.index)[0].scale;
  }

  get active() {
    return this.phase !== 'flight';
  }
  get grounded() {
    return this.phase === 'grounded';
  }
  get committed() {
    return this.braking >= 0.28;
  }
  private get low() {
    return this.duration - this.elapsed < 1.05 || this.f.y - this.restY < 4.5;
  }

  private get unavailable() {
    const { f, land } = this;
    if (land.frontier || flat(f, this.target) > range) return 'Fly within 365 m of the summit.';
    if (f.pitch < -0.56 || f.speed > 41) return 'Brake and level out before turning in.';
    if (f.y < Math.max(45, this.clearance() + 13, crossing(f) - 6))
      return 'Climb clear of the ridge to begin the approach.';
    return '';
  }

  get ready() {
    return !this.active && !this.unavailable;
  }

  get action() {
    if (this.pending) return '';
    if (this.phase === 'flight') return 'Land';
    if (this.phase === 'approach') return 'Cancel';
    if (this.phase === 'flare') return this.low ? 'Touch and go' : 'Go around';
    if (this.grounded) return 'Take off';
    return '';
  }

  get hint() {
    if (this.pending) return 'Touch and go. Launching once the feet settle.';
    switch (this.phase) {
      case 'flight':
        return this.unavailable || 'Request a landing on the summit.';
      case 'approach':
        if (this.committed) return 'Braking for the field. Cancel to resume free flight.';
        return flat(this.f, this.target) < brakeRange
          ? 'Hold brake to land or keep circling.'
          : 'Steer or dash on approach. Hold brake within 140 m.';
      case 'flare':
        return this.low ? 'Feet down. Touch and go to launch again.' : 'Flare. Go around to break off.';
      case 'grounded':
        return 'On the summit. Look around or take off.';
      case 'takeoff':
        return 'Climbing over the cliff.';
      case 'go-around':
        return 'Climbing clear of the summit.';
    }
  }

  // The usual wingman slot passes through the summit camera. Let the
  // smaller dragon wheel over the valley until her rider clears the lip.
  companion(p: Bird, t: number): Bird {
    const { f, from, framing: u, orbit } = this;
    if (!u) return p;
    const a = orbit - orbitSpeed * this.elapsed;
    const delta = wrap(orbit - from.yaw) - orbitSpeed * this.elapsed - wrap(p.yaw - from.yaw);
    return {
      x: mix(p.x, f.x + 43 + 17 * Math.cos(a), u),
      y: mix(p.y, f.y + 8 + 1.3 * Math.sin(t * 0.65), u) + 12 * Math.sin(Math.PI * u),
      z: mix(p.z, f.z - 27 + 17 * Math.sin(a), u),
      yaw: p.yaw + delta * u,
      pitch: mix(p.pitch, 0.086 * Math.cos(t * 0.65), u),
      roll: mix(p.roll, -0.65, u)
    };
  }

  toggle() {
    if (this.phase === 'flight') {
      if (!this.ready) return;
      this.braking = 0;
      this.phase = 'approach';
      this.elapsed = 0;
      this.steer();
    } else if (this.phase === 'approach') this.release();
    else if (this.phase === 'flare') {
      // Below a wingbeat's stopping distance the feet must take the load.
      if (this.low) this.pending = true;
      else this.depart('go-around');
    } else if (this.grounded) {
      if (this.elapsed < 1.18) this.pending = true;
      else this.depart('takeoff');
    }
  }

  private release() {
    this.phase = 'flight';
    this.stance = undefined;
    this.f.grounded = false;
    this.fold = this.framing = this.braking = 0;
    this.dust = -1;
    Object.assign(this.focus, this.target);
  }

  // Look ahead along the current heading and under both wing roots.
  private clearance() {
    const { f, land } = this;
    const sin = Math.sin(f.yaw),
      cos = Math.cos(f.yaw);
    let h = -Infinity;
    for (const d of [0, 9, 20, 34, 52, 78]) {
      const x = f.x + d * sin,
        z = f.z - d * cos;
      for (const w of [-9, 0, 9]) {
        const y = land.top(x + w * cos, z + w * sin, 2);
        h = Math.max(h, y - Math.max(0, d - 17) * 0.45);
      }
    }
    return h;
  }

  private steer() {
    const { f, focus } = this;
    const a = Math.atan2(f.z - centre.z, f.x - centre.x);
    const r = flat(f, centre);
    const yaw = a - Math.atan2(r - radius, 31);
    const h = Math.max(
      centre.y - (this.committed ? 6 * ease((-a - 1.4) / 1.25) : 0),
      this.clearance() + 29,
      crossing(f)
    );
    const lead = clamp(r - radius, 32, 83);
    focus.x = f.x + lead * Math.sin(yaw);
    focus.z = f.z - lead * Math.cos(yaw);
    focus.y = h;
    return { r, a, h, yaw };
  }

  private approach(dt: number, input: Pilot) {
    const { f } = this;
    if (!this.committed) this.braking = input.brake && flat(f, this.target) <= brakeRange ? this.braking + dt : 0;
    const { r, a, h, yaw } = this.steer();
    const err = wrap(yaw - f.yaw);
    // Feed forward enough bank to hold the orbit. A rider can tighten
    // or widen the circuit, climb or dash on the inbound leg.
    const turnRate = f.tune.turn * clamp(27 / f.speed, 0.48, 1.3);
    const bank = -Math.asin(clamp(f.speed / (radius * turnRate), 0, 0.83)) * ease((103 - r) / 49);
    const assist = this.committed ? 0.21 : 0.75;
    const dash = input.dash && !input.brake && !this.committed && r > 108;
    const inbound = dash ? 34 : input.brake ? 18 : f.tune.cruise;
    const desired = this.committed ? 18.6 : r > 100 ? inbound : 21;
    const lift = clamp((h - f.y) * 0.054 + 0.065 * f.roll ** 2 + input.lift * assist, -0.65, 1);
    advance(
      f,
      {
        turn: clamp(err * 2.4 + bank + input.turn * assist, -1, 1),
        lift,
        dash,
        brake: Math.abs(err) > 1.12 || f.speed > desired,
        follow: false
      },
      this.land,
      dt
    );
    if (
      !this.committed ||
      a > -2.56 ||
      a < -2.98 ||
      Math.abs(r - radius) > 10 ||
      Math.abs(wrap(f.yaw - a)) > 0.47 ||
      f.speed < 15.6 ||
      f.speed > 21.5 ||
      f.y > 98 ||
      f.y < 76 ||
      Math.abs(f.pitch) > 0.41
    )
      return;
    this.phase = 'flare';
    this.orbit = 4.78;
    this.elapsed = 0;
    this.from = { ...f };
    const d = forward(f);
    this.velocity = { x: d.x * f.speed, y: d.y * f.speed, z: d.z * f.speed };
    this.duration = flat(f, this.target) / (f.speed * 0.785) + 0.12 * f.tune.load;
    // Finish the nearest complete stroke with the chest up. A low
    // shoulder here drives the forearm into the paving during compression.
    const projected = f.beat + 3.55 * f.tune.cadence * this.duration;
    this.lastBeat = 2.57 + TAU * Math.round((projected - 2.57) / TAU);
    Object.assign(this.focus, this.target);
    this.flare();
  }

  private flare() {
    const { elapsed: t, duration: T, f, from: p, target: b, velocity: v } = this;
    const u = clamp(t / T),
      left = T - t;
    // Flatten the final tangent along the paved approach. The sideward
    // velocity dies before the forward motion, then all four feet stop.
    const dx = b.x - p.x,
      correction = v.x * T - 3 * dx;
    f.x = b.x + (u * correction - dx) * (1 - u) ** 3;
    f.y = at(p.y, this.restY, v.y, -2.3, u, T);
    f.z = at(p.z, b.z, v.z, 0, u, T);
    const vx = ((3 * dx + correction * (1 - 4 * u)) * (1 - u) ** 2) / T;
    const vz = rate(p.z, b.z, v.z, 0, u, T);
    f.climb = rate(p.y, this.restY, v.y, -2.3, u, T);
    f.speed = Math.hypot(vx, f.climb, vz);
    f.yaw = wrap(-PI + Math.atan2(-vx, vz) * (1 - ease((u - 0.68) / 0.29)));
    const lift = ease((u - 0.34) / 0.41);
    f.pitch = mix(Math.atan2(f.climb, Math.hypot(vx, vz)), 0.19, lift) * ease(left / 0.87);
    f.roll = p.roll * (1 - ease(u / 0.39));
    f.power = mix(p.power, 0.78, lift) * ease(left / 1.44);
    const cadence = f.tune.cadence;
    f.beat = at(p.beat, this.lastBeat, (2.82 + p.power * 1.45) * cadence, 1.1 * cadence, u, T);
    this.fold = ease(1 - left / 2.06);
    this.framing = ease((u - 0.12) / 0.85);
    this.stance = { fly: 1 - 0.4 * ease(1 - left / 1.17), reach: this.fold, mount: 1, impact: 0 };
    if (left > 0) return;
    Object.assign(f, { x: b.x, y: this.restY, z: b.z, yaw: PI, pitch: 0, roll: 0, climb: 0, speed: 0, grounded: true });
    this.orbit -= orbitSpeed * this.elapsed;
    this.phase = 'grounded';
    this.elapsed = 0;
    this.dust = 0;
    this.rest(0);
  }

  private rest(dt: number) {
    const t = this.elapsed;
    const impact = ease(t / 0.27) * (1 - ease((t - 0.27) / 0.65));
    this.stance = {
      fly: 0.6 * (1 - ease(t / 1.18)),
      mount: 1,
      impact: 0.57 * impact,
      reach: 1,
      jaw: 0.26 * ease((t - 0.44) / 0.44) * (1 - ease((t - 0.88) / 0.64))
    };
    this.f.effort = clamp(this.f.effort + dt * 0.27);
    if (this.pending && t >= 1.18) this.depart('takeoff');
  }

  private depart(phase: 'takeoff' | 'go-around') {
    this.pending = false;
    this.orbit -= orbitSpeed * this.elapsed;
    this.phase = phase;
    this.from = { ...this.f };
    this.elapsed = 0;
    this.startFold = this.fold;
    this.startFly = this.stance?.fly ?? 1;
    this.startJaw = this.stance?.jaw ?? 0;
    this.startFraming = this.framing;
    this.duration = phase === 'takeoff' ? 4.25 : 3.87;
    if (phase === 'takeoff') {
      // Begin the first downstroke from the top of the folded wings.
      this.f.beat += wrap(1.85 - this.f.beat);
      this.from.beat = this.f.beat;
    }
  }

  private leave(dt: number) {
    const { f, from: p, elapsed: t } = this;
    const takeoff = this.phase === 'takeoff';
    const air = Math.max(0, t - (takeoff ? 0.59 : 0));
    const jump = ease(air / 1.05);
    const turn = ease((air - 0.32) / 3.03);
    const impact = takeoff ? 0.6 * ease(t / 0.37) * (1 - ease((t - 0.37) / 0.32)) : 0;
    const wing = ease(t / (takeoff ? 0.95 : 0.58));
    f.grounded = takeoff && air === 0;
    if (f.grounded) f.beat = p.beat + 0.4 * (t / 0.59) ** 4;
    f.yaw = wrap(p.yaw + wrap(1.14 - p.yaw) * turn);
    f.pitch = mix(p.pitch, 0.34, jump) - 0.29 * ease((air - 2.11) / 1.36);
    f.roll = p.roll * (1 - jump) - 0.84 * Math.sin(PI * turn);
    const speed = mix(p.speed, f.tune.cruise, ease(air / 2.58));
    f.power = mix(p.power, 0.95, wing) - 0.48 * ease((air - 1.61) / 1.62);
    const d = forward(f);
    // At flare the nose rises while the flight path still points down.
    // Carry the sink rate into a go-around and bleed it off under lift.
    const release = ease(air / 0.46);
    const forwardSpeed = mix(
      Math.sqrt(Math.max(0, p.speed ** 2 - p.climb ** 2)),
      Math.hypot(d.x, d.z) * speed,
      release
    );
    f.climb = mix(p.climb, d.y * speed, release) + (takeoff ? 21 : 17) * Math.sin(PI * jump);
    f.speed = Math.hypot(forwardSpeed, f.climb);
    f.x += Math.sin(f.yaw) * forwardSpeed * dt;
    f.y += f.climb * dt;
    f.z -= Math.cos(f.yaw) * forwardSpeed * dt;
    this.fold = this.startFold * (1 - ease((air - 0.24) / 1.13));
    this.framing = this.startFraming * (1 - ease((air - 0.1) / 3.2));
    this.stance = {
      fly: mix(this.startFly, 1, wing),
      mount: 1,
      reach: this.fold,
      impact,
      jaw: this.startJaw * (1 - wing)
    };
    if (takeoff && air > 0 && air <= dt) this.dust = 0;
    if (t >= this.duration) this.release();
  }

  tick(dt: number, pilot: Pilot) {
    for (let left = dt; left > 1e-9 && this.active; left -= STEP) this.step(Math.min(left, STEP), pilot);
  }

  private step(dt: number, pilot: Pilot) {
    this.elapsed += dt;
    if (this.dust >= 0) this.dust = this.dust + dt < 4 ? this.dust + dt : -1;
    if (this.phase === 'approach') return this.approach(dt, pilot);
    if (this.phase === 'flare') this.flare();
    else if (this.grounded) this.rest(dt);
    else this.leave(dt);
    const { f } = this;
    f.clearance = f.y - this.land.top(f.x, f.z, 2.1);
    f.warning = f.edge = false;
    f.surge = 0;
    if (!f.grounded && this.phase !== 'flare') f.beat += dt * (2.82 + f.power * 1.45) * f.tune.cadence;
  }
}
