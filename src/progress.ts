import type { Memory } from './sim/rescue';
import { clamp } from './sim/course';
import { presets } from './rider/pose';
import { courseIds, type Course } from './tutorial/courses';

export const KEY = 'war-games.v1';
export const defaults = {
  sensitivity: 1, invert: false, reduced: false, master: 0.8, music: 0.58, effects: 0.84, wind: 0.6,
  tutorials: true, muted: false, quality: 'auto' as 'auto' | 'low' | 'high'
};
export type Settings = typeof defaults;
export type Save = {
  settings: Settings;
  rider: number;
  lesson: boolean;
  learned: Course[];
  victory: boolean;
  arrived: boolean;
  endings: string[];
  checkpoint: string;
  rescue?: Memory;
  seed: number;
  storySeed?: number;
  best: number;
};

export class Journal {
  data: Save = { settings: { ...defaults }, rider: 0, lesson: false, learned: [], victory: false, arrived: false,
    endings: [], checkpoint: '', seed: 1, best: 0 };
  memory = false;

  constructor(private storage: () => Pick<Storage, 'getItem' | 'setItem'> = () => localStorage) {
    if (typeof matchMedia === 'function') this.data.settings.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let raw: string | null;
    try { raw = this.storage().getItem(KEY); }
    catch {
      this.memory = true;
      return;
    }
    if (!raw) return;
    try {
      const source = JSON.parse(raw);
      if (!source || typeof source !== 'object') return;
      const s = this.data;
      if (Number.isInteger(source.rider) && presets[source.rider]) s.rider = source.rider;
      for (const key of ['lesson', 'victory', 'arrived'] as const) s[key] = source[key] === true;
      if (Number.isInteger(source.storySeed)) s.storySeed = source.storySeed >>> 0;
      if (Number.isInteger(source.seed)) s.seed = source.seed >>> 0;
      if (Number.isFinite(source.best) && source.best > 0) s.best = source.best;
      if (Array.isArray(source.endings)) s.endings = ['resson', 'eltuval'].filter(x => source.endings.includes(x));
      if (['lesson', 'match', 'night', 'choice', 'resson', 'eltuval'].includes(source.checkpoint)) {
        s.checkpoint = source.checkpoint;
      }
      const m = source.rescue;
      if (source.checkpoint === 'rescue' && m && Number.isInteger(m.seed) && Number.isFinite(m.time) && m.time >= 0 &&
          m.time <= 135 && Number.isInteger(m.holder) && m.holder >= -1 && m.holder < 3 &&
          Number.isFinite(m.danger) && m.danger >= 0 && m.danger < 0.65 && Number.isInteger(m.passes) &&
          Number.isInteger(m.counters) && Array.isArray(m.wing) && m.wing.length === 11 && m.wing.every((row: number[]) =>
            Array.isArray(row) && row.length === 7 && row.every(x => Number.isFinite(x) && Math.abs(x) < 1300))) {
        s.storySeed = m.seed;
        s.checkpoint = 'rescue';
        s.rescue = m;
      } else if (source.checkpoint === 'rescue') s.checkpoint = 'match';
      if (Array.isArray(source.learned)) s.learned = courseIds.filter(id => source.learned.includes(id));
      const opts = source.settings ?? {};
      for (const key of ['invert', 'reduced', 'muted', 'tutorials'] as const) {
        if (typeof opts[key] === 'boolean') s.settings[key] = opts[key];
      }
      for (const key of ['music', 'master', 'wind', 'effects'] as const) {
        if (Number.isFinite(opts[key])) s.settings[key] = clamp(opts[key]);
      }
      if (Number.isFinite(opts.sensitivity)) s.settings.sensitivity = clamp(opts.sensitivity, 0.35, 2);
      if (['auto', 'low', 'high'].includes(opts.quality)) s.settings.quality = opts.quality;
    } catch {
      // Leave a corrupt save alone until the player makes a new choice.
    }
  }

  learn(course: Course) {
    if (this.data.learned.includes(course)) return;
    this.data.learned.push(course);
    this.save();
  }

  saveRescue(m: Memory) {
    if (m.time > 135 || m.danger >= 0.65) return;
    this.data.rescue = m;
    this.data.checkpoint = 'rescue';
    this.data.storySeed = m.seed;
    this.save();
  }

  restartMatch() {
    delete this.data.rescue;
    this.data.checkpoint = 'match';
    this.save();
  }

  save() {
    try {
      this.storage().setItem(KEY, JSON.stringify(this.data));
      this.memory = false;
    } catch {
      this.memory = true;
    }
  }
}
