import { clamp } from '../sim/course';

export type Mood = 'title' | 'flight' | 'battle' | 'night' | 'grief' | 'victory';

export interface SoundFrame {
  mood: Mood;
  speed?: number;
  bank?: number;
  paused?: boolean;
  stopped?: boolean;
  airborne?: boolean;
  /** Same radians and effort as the mounted dragon's wing pose. */
  phase?: number;
  power?: number;
}

export const score = {
  title: 'sunward',
  flight: 'sunward',
  battle: 'pursuit',
  night: 'vigil',
  grief: 'vigil',
  victory: 'sunward'
} as const;

export const durations = { sunward: 93.3, pursuit: 79, vigil: 50.8, field: 46.51, ridge: 18.8 };

export function placement(pan: number, distance: number) {
  const d = Math.max(0, distance);
  return {
    level: 1 / Math.sqrt(1 + (d / 72) ** 2),
    pan: clamp(pan, -1, 1),
    cutoff: 1300 + 13300 / (1 + d / 64)
  };
}

export function windAt({ speed = 0, bank = 0, airborne, mood }: SoundFrame) {
  const s = airborne ? clamp(speed / 57) : 0;
  const turn = airborne ? clamp(bank, -1.35, 1.35) : 0;
  return {
    gain: (mood === 'grief' ? 0.073 : 0.15) + 0.62 * s ** 1.7 + 0.072 * Math.abs(turn),
    rate: 0.81 + 0.59 * s,
    pan: -0.22 * turn
  };
}

// Wing height follows sin(phase). Start the sound a little before mid-stroke
// to put the pressure peak on the fastest downward part of the sweep.
export function downstroke(previous: number, phase: number) {
  const advance = Math.atan2(Math.sin(phase - previous), Math.cos(phase - previous));
  return advance > 0 && advance < 1.5 && Math.sin(previous - 2.04) < 0 && Math.sin(phase - 2.04) >= 0;
}
