import type { Battle } from '../sim/battle';
import { prompt, type Prompt } from './prompt';

function fork(b: Battle) {
  if (b.centered) return prompt('release-fork', 'strike', 'Release the bolt',
    'Let go of the steering controls and strike inside the ring.');
  const { x, y } = b.arc;
  // Finish one axis at a time so a diagonal drift doesn't alternate the
  // required input every frame. Two offsets of 0.16 fit inside the ring.
  const control = Math.abs(x) > 0.16 ? x < 0 ? 'right' : 'left' : y > 0 ? 'lift' : 'dive';
  const direction = control === 'lift' ? 'up' : control === 'dive' ? 'down' : control;
  return prompt('guide-fork', control, 'Guide the fork ' + direction,
    'You have seven seconds to steer the spark into the ring.');
}

export class BattleLesson {
  step(b: Battle, skipped: ReadonlySet<string>): Prompt | undefined {
    const next = this.choose(b, skipped);
    if (next && !skipped.has(next.id)) return next;
  }

  private choose(b: Battle, skipped: ReadonlySet<string>): Prompt | undefined {
    if (b.result || b.witness || b.mourning || b.crossing) return;
    if (b.stopped) return fork(b);
    if (!b.alive) {
      if (b.saved + b.deaths < 3) return prompt('escort-road', 'follow', 'Escort the survivors',
        'Fly low over the road to help the columns reach the mine faster.');
      return;
    }
    if (!b.acceptsCommands) return;

    if (b.ambush) return b.ambush.xaden ?
      prompt('cover-xaden', 'follow', 'Cover Xaden', 'Stay near the roof while Sgaeyl carries him into range.') :
      prompt('cover-flier', 'follow', 'Cover the flier', 'Stay near the roof while the flier dives in with the blade.');

    if (b.alive === 1) return b.canBlade ?
      prompt('signal-xaden', 'signal', 'Signal Xaden', 'Your lightning is spent, so call Xaden to strike the last venin.') :
      prompt('last-roof', 'follow', 'Find the last venin', 'Get a clear view of the roof within 245 m to signal Xaden.');

    // The blade comes into range first. Save it for the ten-second recharge
    // unless the rider skipped the opening bolt or already used the blade.
    const blade = !skipped.has('flier-blade');
    if (blade && b.canBlade && (b.kills || skipped.has('first-bolt'))) {
      return prompt('flier-blade', 'signal', 'Signal a gryphon flier', b.charge ?
        'Call for an alloy blade during the ten-second lightning recharge.' :
        'A gryphon flier can strike one venin with an alloy blade.');
    }
    if (b.canCast) {
      if (b.alive === 2) return prompt('call-andarna', 'power', 'Call Andarna',
        'Ask Andarna to stop time so you can guide the next bolt.');
      return prompt(b.kills ? 'second-bolt' : 'first-bolt', 'power', 'Strike the venin',
        'A gold mark means a bolt can kill the venin and its wyverns.');
    }
    if (!b.kills) return prompt('approach-resson', 'follow', 'Save at least two columns',
      'Follow the roof markers to hunt all four venin above the road.');
    if (b.alive === 3 && blade && b.lightning >= 0) return prompt('next-roof', 'follow', 'Find the next venin',
      'Get a clear view of the roof within 245 m to signal a flier.');

    // Lead the pursuit away for a moment before demonstrating dragonfire.
    if (!b.drawn && !skipped.has('draw-wyverns') && b.canDraw) return prompt('draw-wyverns', 'pass',
      'Draw off wyverns', 'Call from within 220 m to lure up to three wyverns off the road.');
    // Before the first shot, Tairn's last breath predates this sortie.
    const firstBreath = b.breath > b.time;
    if (!skipped.has('scatter-wyverns') && (firstBreath || b.heat > 0.53) && b.lure <= 5 && b.canHit) {
      return prompt('scatter-wyverns', 'strike', 'Scatter the wyverns',
        'Dragonfire scatters nearby wyverns without harming the venin.');
    }
    if (b.called || b.cooldown) return prompt('evade-wyverns', 'follow', 'Stay ahead of pursuit',
      'Keep moving and bank hard or surge to dodge incoming fire.');
    if (b.charge) return prompt('recharge-bolt', 'follow', 'Let lightning recharge',
      'Stay on course for another pass over the marked roof.');
    return prompt('line-up-venin', 'follow', 'Line up the next strike',
      'Face a roof within 202 m for a gold mark. Use {focus} to switch roofs.');
  }
}
