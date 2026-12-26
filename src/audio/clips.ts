// Mono cue offsets and durations in seconds inside field.mp3.
export const clips = {
  leather0: [0.08, 0.48],
  leather1: [0.64, 0.48],
  leather2: [1.2, 0.48],
  leather3: [1.76, 0.48],
  grip: [2.32, 0.37],
  dagger: [2.77, 0.87],
  rope: [3.72, 0.66],
  heart: [4.46, 0.52],
  wing0: [5.06, 1.31],
  wing1: [6.45, 1.31],
  roar0: [7.84, 3.85],
  roar1: [11.77, 3.23],
  impact: [15.08, 2.63],
  flag0: [17.79, 0.96],
  flag1: [18.83, 0.96],
  click: [19.87, 0.29],
  horn: [20.24, 3.8],
  fire: [24.12, 2.75],
  bolt: [26.95, 5.05],
  rubble: [32.08, 4.55],
  glass: [36.71, 3.8],
  intake: [40.59, 0.84],
  shiver: [41.51, 2.31],
  crash: [43.9, 0.61],
  stone: [44.59, 1.84],
  strain0: [46.51, 1.42],
  strain1: [48.01, 0.81],
  strain2: [48.9, 1.18],
  strain3: [50.16, 1.28]
} as const;

export type Clip = keyof typeof clips;

// Some WebKit builds keep encoder padding. Compare the first leather transient
// with its position in the unpadded render before addressing any later cue.
export function decoderLead(samples: Float32Array, sampleRate: number) {
  const opening = samples.subarray(0, Math.ceil(0.2 * sampleRate));
  const onset = opening.findIndex(x => Math.abs(x) > 0.016) / sampleRate;
  return Math.max(0, Math.min(0.052, onset - 0.1215));
}
