import { clamp } from '../sim/course';
import { defaults } from '../progress';
import { clips, decoderLead, type Clip } from './clips';
import { downstroke, durations, placement, score, windAt, type SoundFrame } from './motion';
import field from './field.mp3?url';
import pursuit from './pursuit.mp3?url';
import ridge from './ridge.mp3?url';
import sunward from './sunward.mp3?url';
import vigil from './vigil.mp3?url';

export type { SoundFrame, Mood } from './motion';

const files = { field, pursuit, ridge, sunward, vigil };
type Track = keyof typeof files;
type Loop = { source: AudioBufferSourceNode; level: GainNode; pan: StereoPannerNode };
type Volumes = Pick<typeof defaults, 'master' | 'music' | 'effects' | 'wind' | 'muted'>;
const vary = (amount: number) => 1 + (Math.random() * 2 - 1) * amount;

// Clip, gain, playback speed, delay in seconds, stereo offset.
type Layer = readonly [Clip, number, number?, number?, number?];
const cues = {
  click: [['click', 0.34]],
  mount: [
    ['leather0', 0.53],
    ['strain0', 0.49, 0.89, 0.38],
    ['leather2', 0.38, 0.91, 1.62],
    ['strain3', 0.41, 0.97, 2.04]
  ],
  takeoff: [
    ['impact', 0.51, 0.87],
    ['wing0', 0.77, 0.93, 0, -0.68],
    ['wing1', 0.77, 0.91, 0.03, 0.68]
  ],
  wing: [
    ['wing0', 0.46, 1, 0, -0.63],
    ['wing1', 0.46, 1.05, 0.018, 0.63]
  ],
  call: [['roar0', 0.68]],
  flag: [['flag0', 0.53]],
  pass: [
    ['rope', 0.38],
    ['flag1', 0.54, 1.08, 0.06],
    ['leather1', 0.36, 1.2, 0.4]
  ],
  signal: [
    ['horn', 0.16, 1.66],
    ['flag0', 0.42, 1.19]
  ],
  danger: [
    ['shiver', 0.37, 1.32],
    ['heart', 0.48, 1.16]
  ],
  hit: [
    ['dagger', 0.61],
    ['crash', 0.6, 0.81, 0.09]
  ],
  fall: [
    ['intake', 0.47, 0.78],
    ['rope', 0.32],
    ['heart', 0.42, 0.84, 0.65]
  ],
  stop: [
    ['glass', 0.36, 0.79],
    ['heart', 0.25, 0.71, 0.06]
  ],
  catch: [
    ['rope', 0.61, 0.84],
    ['strain2', 0.44, 0.89, 0.03],
    ['grip', 0.34, 0.9, 0.38]
  ],
  lightning: [['bolt', 1.37]],
  collapse: [
    ['rubble', 0.93],
    ['stone', 0.36, 0.83, 1.96, 0.25]
  ],
  egg: [
    ['glass', 0.51, 1.26],
    ['grip', 0.37],
    ['flag0', 0.38, 1, 0.22]
  ],
  horn: [['horn', 0.36, 0.78]],
  fire: [['fire', 0.69]],
  venin: [
    ['shiver', 0.44, 0.65],
    ['roar1', 0.41, 0.78, 0.15]
  ],
  victory: [
    ['flag1', 0.44],
    ['glass', 0.31, 1, 0.12]
  ],
  loss: [
    ['crash', 0.51, 0.7],
    ['shiver', 0.24, 0.77]
  ],
  land: [
    ['impact', 0.7],
    ['grip', 0.43, 0.72, 0.24],
    ['leather3', 0.49, 0.79, 0.42]
  ]
} as const satisfies Record<string, Layer[]>;

export type Cue = keyof typeof cues;
type Pending = [Cue, number, number, number, number];

function gain(ctx: AudioContext, out: AudioNode, amount = 0) {
  const node = ctx.createGain();
  node.gain.value = amount;
  node.connect(out);
  return node;
}

function mixer(ctx: AudioContext) {
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -9;
  limiter.knee.value = 8;
  limiter.ratio.value = 8;
  limiter.attack.value = 0.004;
  limiter.release.value = 0.21;
  limiter.connect(ctx.destination);
  const master = gain(ctx, limiter);
  const music = gain(ctx, master);
  const effects = gain(ctx, master);
  const wind = gain(ctx, master);
  // During the stop, only the glass resonance and heartbeat bypass the valley.
  const valley = gain(ctx, effects, 1);
  const echo = ctx.createDelay(0.25);
  echo.delayTime.value = 0.182;
  const cliff = ctx.createBiquadFilter();
  cliff.frequency.value = 2400;
  valley
    .connect(echo)
    .connect(cliff)
    .connect(gain(ctx, effects, 0.097));
  return { master, music, effects, wind, valley };
}

function loop(ctx: AudioContext, output: AudioNode, buffer: AudioBuffer, offset = 0): Loop {
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  const level = gain(ctx, output);
  const pan = ctx.createStereoPanner();
  source.connect(pan).connect(level);
  source.start(0, offset);
  return { source, level, pan };
}

export class Soundscape {
  private ctx?: AudioContext;
  private decoder?: BaseAudioContext;
  private bus?: ReturnType<typeof mixer>;
  private frame: SoundFrame = { mood: 'title' };
  private volume: Volumes = { ...defaults };
  private unlocked = false;
  private closed = false;
  private buffers = new Map<Track, AudioBuffer>();
  private requests = new Map<Track, AbortController>();
  private retry = new Map<Track, number>();
  private pending: Pending[] = [];
  private last = new Map<Cue, number>();
  private theme?: Loop & { track: Track };
  private wind?: Loop;
  private lead = 0;
  private phase = 0;
  private beatIn = 1.05;
  private callIn = 9;
  private creakIn = 1.12;
  private checkIn = 0;
  private gustIn = 0;
  private takeoffAt = -Infinity;

  /** Only trusted interactions can start Web Audio. Safe on repeated gestures. */
  unlock() {
    if (this.closed || typeof window === 'undefined' || !window.AudioContext) return;
    this.unlocked = true;
    if (this.volume.muted || !this.volume.master) return;
    if (!this.ctx) {
      try {
        const ctx = new AudioContext({ latencyHint: 'interactive' });
        this.bus = mixer(ctx);
        this.ctx = ctx;
        try {
          // Keep decoded PCM independent of a 48 or 96 kHz hardware clock.
          const compact = (navigator.hardwareConcurrency || 8) <= 4 || matchMedia('(pointer: coarse)').matches;
          this.decoder = new OfflineAudioContext(2, 1, compact ? 24000 : 32000);
        } catch {
          this.decoder = ctx;
        }
        document.addEventListener('visibilitychange', this.onVisibility);
        document.addEventListener('touchend', this.onTouch, { passive: true });
        this.levels();
        this.request();
      } catch {
        return;
      }
    }
    this.onTouch();
  }

  private onTouch = () => {
    const ctx = this.ctx;
    if (ctx && !document.hidden && ctx.state !== 'running') void ctx.resume().catch(() => {});
  };

  private onVisibility = () => {
    if (document.hidden) void this.ctx?.suspend().catch(() => {});
    else this.onTouch();
  };

  setVolumes(patch: Partial<Volumes>) {
    for (const channel of ['master', 'music', 'effects', 'wind'] as const) {
      const value = patch[channel];
      if (value !== undefined && Number.isFinite(value)) this.volume[channel] = clamp(value);
    }
    if (typeof patch.muted === 'boolean') this.volume.muted = patch.muted;
    if (this.unlocked && !this.ctx) this.unlock();
    this.levels();
    this.request();
  }

  private levels() {
    if (!this.bus || !this.ctx) return;
    const { master, music, wind, effects, valley } = this.bus;
    const volume = this.volume,
      now = this.ctx.currentTime;
    const { paused, stopped } = this.frame;
    master.gain.setTargetAtTime(paused || volume.muted ? 0 : volume.master, now, 0.013);
    music.gain.setTargetAtTime(stopped ? 0 : volume.music, now, stopped ? 0.032 : 0.14);
    wind.gain.setTargetAtTime(stopped ? 0 : volume.wind, now, 0.037);
    effects.gain.setTargetAtTime(volume.effects, now, 0.02);
    valley.gain.setTargetAtTime(stopped ? 0 : 1, now, 0.018);
  }

  private request() {
    const volume = this.volume;
    if (!this.ctx || this.closed || volume.muted || !volume.master) return;
    if (volume.effects) void this.load('field');
    if (volume.wind) void this.load('ridge');
    if (volume.music) void this.load(score[this.frame.mood]);
    this.startLayers();
    this.checkIn = 1;
  }

  private async load(track: Track) {
    if (!this.decoder || this.buffers.has(track) || this.requests.has(track)) return;
    const retry = this.retry.get(track);
    if (retry && performance.now() < retry) return;
    const controller = new AbortController();
    this.requests.set(track, controller);
    const timeout = setTimeout(() => controller.abort(), 24000);
    try {
      const response = await fetch(files[track], { signal: controller.signal, cache: retry ? 'reload' : 'default' });
      if (!response.ok) throw Error('Audio unavailable');
      const buffer = await this.decoder.decodeAudioData(await response.arrayBuffer());
      // Some decoders accept the prefix of an interrupted transfer.
      if (Math.abs(buffer.duration - durations[track]) > 0.15) throw Error('Incomplete audio');
      if (this.closed) return;
      if (track === 'field') this.lead = decoderLead(buffer.getChannelData(0), buffer.sampleRate);
      this.buffers.set(track, buffer);
      this.retry.delete(track);
      this.startLayers();
      if (track === 'field') {
        for (const [cue, pan, distance, strength, at] of this.pending.splice(0)) {
          if (performance.now() - at < 550) this.play(cue, pan, distance, strength);
        }
      }
    } catch {
      // Retry only an audible stem. A failed sound never blocks flight.
      this.retry.set(track, performance.now() + (retry ? 15000 : 900));
    } finally {
      clearTimeout(timeout);
      this.requests.delete(track);
    }
  }

  private startLayers(restart = false) {
    if (!this.ctx || !this.bus) return;
    const wind = this.buffers.get('ridge');
    if (!this.wind && wind) {
      this.wind = loop(this.ctx, this.bus.wind, wind);
      this.gust();
    }
    const mood = this.frame.mood;
    const track = score[mood];
    const buffer = this.buffers.get(track);
    const now = this.ctx.currentTime;
    if (this.theme && (this.theme.track !== track || restart)) {
      this.theme.level.gain.setTargetAtTime(0, now, restart ? 0.131 : 0.37);
      this.theme.source.stop(now + (restart ? 0.94 : 2.3));
      this.theme = undefined;
    }
    if (this.theme || !buffer || !this.volume.music) return;
    const launch = track === 'sunward' && now - this.takeoffAt < 2;
    const offset = mood === 'victory' ? 62.34 : launch ? 40.48 + now - this.takeoffAt : mood === 'grief' ? 4.02 : 0;
    this.theme = { ...loop(this.ctx, this.bus.music, buffer, offset), track };
    this.theme.level.gain.setTargetAtTime(1, now, launch ? 0.09 : 0.23);
  }

  private gust() {
    if (!this.ctx || !this.wind) return;
    const { gain, rate, pan } = windAt(this.frame),
      now = this.ctx.currentTime;
    this.wind.level.gain.setTargetAtTime(gain, now, 0.19);
    this.wind.source.playbackRate.setTargetAtTime(rate, now, 0.28);
    this.wind.pan.pan.setTargetAtTime(pan, now, 0.14);
  }

  private emit(
    [clip, strength, pitch = 1, delay = 0, side = 0]: Layer,
    pan = 0,
    distance = 0,
    scale = 1,
    inner = false
  ) {
    const ctx = this.ctx,
      bus = this.bus,
      buffer = this.buffers.get('field');
    if (!ctx || !bus || !buffer || !this.volume.effects || scale <= 0) return;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = pitch * vary(0.042);
    const space = placement(pan + side / (1 + distance / 16), distance);
    const channel = ctx.createStereoPanner();
    channel.pan.value = space.pan;
    const level = gain(ctx, inner ? bus.effects : bus.valley, space.level * strength * scale);
    if (distance > 6) {
      const air = ctx.createBiquadFilter();
      air.frequency.value = space.cutoff;
      source.connect(air).connect(channel);
    } else source.connect(channel);
    channel.connect(level);
    const [offset, length] = clips[clip];
    source.start(ctx.currentTime + delay, offset + this.lead, length);
  }

  play(cue: Cue, pan = 0, distance = 0, strength = 1) {
    const ctx = this.ctx,
      v = this.volume;
    if (!ctx || this.closed || v.muted || !v.master || this.frame.paused) return;
    const now = ctx.currentTime;
    if (now - (this.last.get(cue) ?? -Infinity) < (cue === 'fire' ? 0.38 : 0.084)) return;
    if (cue === 'takeoff' && score[this.frame.mood] === 'sunward' && now - this.takeoffAt > 0.65) {
      this.takeoffAt = now;
      this.startLayers(true);
    }
    if (!v.effects) return;
    if (!this.buffers.has('field')) {
      if (this.pending.length >= 12) this.pending.shift();
      this.pending.push([cue, pan, distance, strength, performance.now()]);
      return;
    }
    this.last.set(cue, now);
    for (const layer of cues[cue]) {
      const clip = layer[0];
      const picked = clip === 'roar0' && Math.random() < 0.5 ? 'roar1' : clip;
      const spec: Layer = picked === clip ? layer : [picked, layer[1]];
      this.emit(spec, pan, distance, clamp(strength, 0, 2), cue === 'stop' || cue === 'catch');
    }
  }

  update(dt: number, frame: SoundFrame) {
    const old = this.frame;
    this.frame = frame;
    if (!this.ctx || this.closed) return;
    if (old.paused !== frame.paused || old.stopped !== frame.stopped) this.levels();
    if (frame.paused || this.volume.muted || !this.volume.master) return;
    if (old.mood !== frame.mood || (this.checkIn -= dt) <= 0) {
      this.request();
      if (old.mood !== frame.mood && score[old.mood] === score[frame.mood] && frame.mood === 'victory')
        this.startLayers(true);
    }
    if (frame.stopped) {
      if (!old.stopped) this.beatIn = 1.17;
      if ((this.beatIn -= dt) <= 0) {
        this.emit(['heart', 0.19, 0.72], 0, 0, 1, true);
        this.beatIn = 1.22;
      }
      return;
    }
    if ((this.gustIn -= dt) <= 0) {
      this.gust();
      this.gustIn = 1 / 24;
    }
    const { airborne, phase, power = 0.75, bank = 0, mood } = frame;
    const previous = this.phase;
    this.phase = phase ?? previous + dt * 2.74;
    if (airborne && old.airborne && downstroke(previous, this.phase) && this.ctx.currentTime - this.takeoffAt > 0.83)
      this.play('wing', 0, 0, 0.075 + 0.94 * power);
    if (airborne && (this.creakIn -= dt * (0.63 + 1.51 * Math.abs(bank))) <= 0) {
      const clip = (['strain0', 'strain1', 'strain2', 'strain3'] as const)[Math.floor(Math.random() * 4)];
      this.emit([clip, 0.14 + 0.135 * Math.abs(bank), 1.03], clamp(bank, -0.4, 0.4));
      this.creakIn = 2.41 * vary(0.33);
    }
    if (mood !== 'night' && mood !== 'grief' && (this.callIn -= dt) <= 0) {
      this.play('call', Math.random() < 0.5 ? -0.75 : 0.75, 210 * vary(0.23), 0.8);
      this.callIn = (mood === 'battle' ? 12 : 18) * vary(0.32);
    }
  }

  dispose() {
    this.closed = true;
    this.requests.forEach(request => request.abort());
    this.buffers.clear();
    this.theme = this.wind = undefined;
    this.bus = undefined;
    this.decoder = undefined;
    if (this.ctx) {
      document.removeEventListener('visibilitychange', this.onVisibility);
      document.removeEventListener('touchend', this.onTouch);
      void this.ctx.close().catch(() => {});
      this.ctx = undefined;
    }
  }
}
