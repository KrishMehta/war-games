import type { Flight } from './flight';
import type { Chime } from './match';
import type { Result } from './play';

const height = 180;
const floor = 33;

export class Dive {
  result: Result | null = null;
  pulling = false;
  peak = 0;
  loss = 0;
  level = 0;

  constructor(readonly f: Flight, readonly chime: Chime) {
    Object.assign(f, { x: 219, y: height, z: 310, yaw: -0.12 });
  }

  get room() { return Math.ceil(this.f.y - floor); }
  get needed() { return Math.max(0, Math.ceil(72 - this.loss)); }

  tick(dt: number, time: number) {
    const f = this.f;
    this.peak = Math.max(this.peak, f.speed);
    this.loss = Math.max(this.loss, height - f.y);
    if (this.room <= 0 || time > 21) {
      this.result = { won: false, title: this.room <= 0 ? 'Below the line' : 'Out of time',
        event: this.room <= 0 ? 'You crossed the training floor before pulling out.' : 'The dive window closed.',
        detail: 'Pitch down in a straight line. Start climbing as soon as the second horn sounds.' };
    } else if (!this.pulling && !this.needed && f.speed >= 37) {
      this.pulling = true;
      this.chime('horn');
    } else if (this.pulling) {
      this.level = f.pitch > 0.04 ? this.level + dt : 0;
      if (this.level > 0.46) {
        this.result = { won: true, title: 'Clean recovery',
          event: `You dropped ${Math.round(this.loss)} m and reached ${Math.round(this.peak)} m/s.`,
          detail: `You pulled out with ${Math.floor(height - floor - this.loss)} m to spare above the training floor.` };
      }
    }
  }
}
