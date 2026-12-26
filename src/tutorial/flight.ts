import type { Border } from '../sim/border';
import type { Pilot } from '../sim/flight';
import { flat } from '../sim/land';
import type { Sortie } from '../sim/play';
import { prompt, type Prompt } from './prompt';

const basics = [
  prompt('bank', 'turn', 'Bank into a turn', 'Lean left or right to turn. Release to level your wings.'),
  prompt('dive', 'dive', 'Dive to gain speed', 'Point your nose down. The lower left shows the space below you.'),
  prompt('climb', 'lift', 'Pull out and climb', 'Reverse the dive now. Fast wings need more room to pull up.'),
  prompt('surge', 'dash', 'Surge ahead', 'Spend the gold bar for a burst of speed. Rest to refill it.')
];

export class FirstFlight {
  private braking = 0;
  private looked = false;
  centered = false;

  tick(input: Pilot, dt: number) {
    if (input.brake) this.braking += dt;
  }

  step(run: Sortie, look: { x: number; y: number }, touch: boolean, skipped: ReadonlySet<string>) {
    if (run.goal < 4) return basics[run.goal];
    if (this.braking < 0.48 && !skipped.has('brake')) {
      return prompt('brake', 'brake', 'Slow down', 'Release the surge. Brake to slow down before a tight turn.');
    }
    const angle = Math.hypot(look.x, look.y);
    if (angle > 0.18) this.looked = true;
    if (!this.looked && !skipped.has('look')) return prompt('look', 'look', 'Look around',
      'Look to either side without changing your flight path.');
    if (this.looked && !this.centered && !skipped.has('center')) {
      if (!touch) return prompt('center', 'center', 'Face forward', 'Bring the view back behind the saddle.');
      if (angle > 0.07) return prompt('center', 'none', 'Release to recenter',
        'Lift your finger. The camera returns behind the saddle.', false);
    }
  }
}

export function landingStep(run: Sortie, replay: boolean, attempted: boolean): Prompt | undefined {
  const l = run.landing!;
  if (!l.active) {
    if (!replay && !attempted && run.time > 9) return;
    if (!l.ready) return prompt('approach', 'none', 'Prepare to land', l.hint, false);
    return prompt('land', 'land', 'Land on the summit',
      'Start a guided approach within 365 m of the summit.', replay);
  }
  if (l.phase === 'approach') {
    if (l.committed) return prompt('committed', 'none', 'Brakes set', 'Release the brake. Let your dragon turn in and settle.', false);
    if (flat(run.f, l.target) > 140) return prompt('glide', 'none', 'Follow the approach',
      'Let your dragon line up. Use the landing control again to cancel.', false);
    return prompt('final', 'brake', 'Set the brakes', 'You’re inside 140 m. Hold the brake to commit to the landing.');
  }
  if (l.phase === 'flare') return prompt('flare', 'none', 'Let the wings flare',
    'Wait for touchdown or use the landing control to go around.', false);
  if (l.grounded && l.action) return prompt('launch', 'land', 'Take off again',
    'Lift from the field. Your dragon will carry you over the cliff.', replay);
}

export function borderStep(b: Border): Prompt | undefined {
  switch (b.phase) {
    case 'wards': return prompt('wards', 'follow', 'Cross the wards',
      'Follow Fourth Wing southeast. Calls will fade beyond the veil.');
    case 'lake':
      if (b.canCall) return prompt('hail', 'signal', 'Hail the gryphons',
        'The fliers are close enough to hear you. Send a call across the lake.');
      return b.answer ? prompt('listen', 'follow', 'Circle the lake', 'Stay with the fliers until they finish speaking.') :
        prompt('lake', 'follow', 'Meet the fliers',
        'Follow the blue marker to the lake. Wait until you’re in call range.');
    case 'outpost':
      return b.canCall ? prompt('call', 'signal', 'Call the garrison', 'Send a second hail and listen for an answer from the outpost.') :
        prompt('outpost', 'follow', 'Reach Athebyne', 'Return to the gold course marker. Look for fires on the walls.');
    case 'pass': return prompt('pass', 'follow', 'Reach the pass',
      'The 67-second race is scored. Fly through both gold markers in order.');
    case 'hq': return prompt('hq', 'follow', 'Report to Eltuval', 'Stay on course until headquarters comes into view within 127 m.');
  }
}
