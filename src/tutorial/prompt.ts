import type { Command, Pilot } from '../sim/flight';

export type Control = Command | 'follow' | 'turn' | 'left' | 'right' | 'dive' | 'lift' | 'dash' | 'brake' |
  'look' | 'center' | 'none';
export type Prompt = {
  id: string;
  control: Control;
  title: string;
  detail: string;
  wait: boolean;
};

export function prompt(id: string, control: Control, title: string, detail: string, wait = true): Prompt {
  return { id, control, title, detail, wait };
}

export function holding(control: Control, pilot: Pilot, look: { x: number; y: number }) {
  switch (control) {
    case 'turn': return Math.abs(pilot.turn) > 0.18;
    case 'left': return pilot.turn < -0.12;
    case 'right': return pilot.turn > 0.12;
    case 'dive': return pilot.lift < -0.1;
    case 'lift': return pilot.lift > 0.1;
    case 'dash': return pilot.dash && !pilot.brake;
    case 'brake': return pilot.brake;
    case 'look': return Math.hypot(look.x, look.y) > 0.05;
    case 'follow': return pilot.follow;
    case 'none': return true;
    default: return false;
  }
}
