import { names, skills, type Match } from '../sim/match';
import type { Rescue } from '../sim/rescue';
import type { Result } from '../sim/play';
import { bondCourse, type Course } from './courses';
import { prompt, type Prompt } from './prompt';

export function rescueStep(r: Rescue): Prompt | undefined {
  switch (r.phase) {
    case 'approach':
      return prompt('reach', 'follow', 'Reach Liam', 'Follow the blue marker. You have 32 seconds to reach the fight.');
    case 'fall':
      return prompt('stop', 'power', 'Stop the fall', 'Call Andarna now. She can give you six seconds to reach Liam.');
    case 'still':
      if (r.close) return prompt('catch', 'pass', 'Catch Liam now', 'You’re just below him. Reach up before time starts again.');
      return prompt('under', 'dive', 'Dive below Liam',
        r.warning ? 'Too far to catch him. Keep diving until you’re underneath.' :
        'Hold the dive straight down his line. Wait for the catch cue.');
    case 'channel':
      if (r.ready) return prompt('release', 'strike', 'Strike the spire', 'The ring is charged. Press once to release the lightning.');
      return prompt('charge', 'follow', 'Channel lightning', 'Keep the signal spire in sight until the white ring fills.');
  }
}

function formation(m: Match) {
  if (m.holder < 0) {
    if (m.ready) return prompt('return', 'pass', 'Pass the flag back', 'The gold rider is in reach. A handoff lowers the red danger bar.');
    return prompt('settle', 'follow', 'Keep the wings level', 'You have the flag. Let a teammate draw alongside before passing.');
  }
  if (m.ready && m.time >= 2) return prompt('take', 'pass', 'Take the flag', 'You’re within 59 m and flying side by side. Take the cloth.');
  return prompt('join', 'follow', 'Join ' + m.holderName, 'Follow the gold diamond to match the flag carrier’s height and speed.');
}

function bond(m: Match) {
  const i = m.f.index;
  if (m.powerReady && m.time > 1.2) {
    const [title, detail] = skills[i];
    return prompt('ability', 'power', names[i] + ' · ' + title, detail);
  }
  return prompt('position', 'follow', i === 1 ? 'Line up with the flag' : 'Stay with the carrier',
    m.powerReady ? 'Follow the gold rider. Watch for the best moment to use your power.' : i === 1 ? 'Match the carrier’s heading and height within 90 m for Retrieval.' :
      'Keep pace with the gold marker. Your power needs a clear target.');
}

function scout(m: Match) {
  if (m.signal >= 0 || m.egg >= 0) {
    if (m.focus >= 0) return prompt('back', 'target', 'Select the escort',
      m.focus === 2 ? 'One more switch brings you back to the gold rider.' :
        'Cycle past the towers to the gold rider. ' + (3 - m.focus) + ' switches left.');
    if (m.egg >= 0) return prompt('egg', 'follow', 'Guard the flag',
      m.story ? 'The blue courier has the egg. Stay near the flag until they rejoin.' :
        'The egg is in flight. Protect the flag until the courier clears the tower.');
    return prompt('cover', 'follow', 'Cover the carrier',
      m.rescue?.safe ? 'Liam is safe. Guard the flag while the strike squad gets the egg.' :
        'The blue riders will search the tower. Keep the flag safe.');
  }
  if (m.clue) return prompt('relay', 'signal', 'Signal the tower', 'Both guards turned back. Send the strike squad to this watch.');
  if (m.guardsBroke) {
    if (m.focus === m.hiding) return prompt('face', 'follow', 'Face the guarded watch',
      'Keep the tower in sight within 395 m to send a clear signal.');
    return prompt('turn', 'target', 'Track the guards', 'Cycle back to the watch the two red guards turned to defend.');
  }
  if (m.focus < 0) return prompt('focus', 'target', 'Select a watch',
    m.intel.size ? 'That search came up empty. Try another tower.' :
      'The egg is in one of three towers. Switch from the flag to a watch.');
  if (m.feints[m.focus] || m.intel.has(m.focus)) return prompt('decoy', 'target', 'Try the next watch',
    'No one turned to defend this tower. Test another one.');
  return prompt('feint', 'follow', 'Feint at ' + m.targeting,
    'Approach the tower. Watch the two riders with red pennants.');
}

export class ExerciseLesson {
  private firstBreak = -1;
  private abilityAt = -1;
  private turnAt = -1;
  private inspected = [-1, -1, -1];
  private finished = -1;
  result?: Result;

  constructor(private course: Course | undefined, private needs: (id: Course) => boolean,
    private learn: (id: Course) => void, private firstMatch: boolean) {}

  step(m: Match, skipped: ReadonlySet<string>): Prompt | undefined {
    const r = m.rescue;
    // Standalone practice starts at the duel and ends at the spire.
    // The approach and return to the carrier are new in the story.
    if (r && !r.safe) {
      if (this.needs('rescue') || (this.firstMatch && r.phase === 'approach')) return rescueStep(r);
      return;
    }
    if (r?.safe) this.learn('rescue');
    if (m.passes >= 2 && m.holder >= 0) this.learn('formation');
    if (m.practice) return m.passes < 2 && this.needs('formation') ? formation(m) : undefined;

    const power = bondCourse(m.f.index);
    if (m.power) {
      this.learn(power);
      if (this.abilityAt < 0) this.abilityAt = m.time;
      if (this.course === power) {
        if (this.finished < 0) this.finished = m.time;
        if (m.time - this.finished > 2.1) this.result = { won: true, title: skills[m.f.index][0],
          event: names[m.f.index] + ' used ' + skills[m.f.index][0] + '. ' + skills[m.f.index][1],
          detail: 'Use this power in an alternate match. It takes 22 seconds to recover.' };
        return prompt('activated', 'none', skills[m.f.index][0] + ' active',
          m.f.index === 1 ? 'You took the flag from beyond normal handoff range.' :
            'Your power will be ready again in 22 seconds.', false);
      }
    }
    if (this.course === power) return bond(m);

    if (m.counters && this.firstBreak < 0) this.firstBreak = m.time;
    if (m.drew && m.counters) {
      this.learn('defense');
      if (this.course === 'defense') {
        if (this.finished < 0) this.finished = m.time;
        if (m.time - this.finished > 1.6) this.result = { won: true, title: 'Flag defended',
          event: 'You drew a hunter off the flag and broke a close attack.',
          detail: 'One command does both jobs. Fly close to intercept or call from farther out to draw pursuit.' };
        return prompt('defended', 'none', 'Hunter driven off', 'Watch the attacker break away from the flag.', false);
      }
    }
    // Going straight to a tower or resuming after the rescue must never
    // send a player back through the opening handoff sequence.
    if (!r && m.signal < 0 && m.focus < 0 && !m.guardsBroke && !m.intel.size && m.time < 14) {
      const defend = this.needs('defense');
      if (defend && !m.drew && !skipped.has('draw') && m.time > 0.8 && m.defense === 'draw') {
        return prompt('draw', 'strike', 'Draw a hunter away', 'A distant rival will chase you instead of the flag. Keep it moving.');
      }
      if (this.needs(power) && m.f.index === 1 && m.retrieval && !skipped.has('ability')) return bond(m);
      if (this.needs('formation') && m.passes < 2) return formation(m);
      // If we already drew the hunters off, start the feint while the
      // defenders are still ahead of us. Teach close defense on the return.
      if (defend && !m.counters && (!m.drew || !this.needs('watch')) && !skipped.has('intercept')) {
        if (m.defense === 'intercept') return prompt('intercept', 'strike', 'Break the attack',
          'A rival is close now. The same command knocks them off course.');
        return prompt('escort', 'follow', 'Guard the gold rider', m.drew ?
          'You drew off a hunter. Watch for a close attacker as you fly back.' :
          'Stay beside the carrier. A full red bar means First Wing takes the flag.');
      }
      if (this.firstBreak >= 0 && m.time - this.firstBreak < 1.3 && this.needs('watch')) {
        return prompt('clear', 'none', 'Hunter driven off', 'The flag is safe for a moment. Watch the red rider turn away.', false);
      }
      if (this.needs(power) && !m.power && !skipped.has('ability') && (m.powerReady || m.time < 10)) return bond(m);
      if (this.abilityAt >= 0 && m.time - this.abilityAt < 1.3 && this.needs('watch')) {
        return prompt('used', 'none', skills[m.f.index][0] + ' active', 'Your power will be ready again in 22 seconds.', false);
      }
    }
    if (this.course === 'defense') {
      if (m.defense === 'draw' && !m.drew) return prompt('draw', 'strike', 'Draw off a hunter', 'Pull a rival away from the flag.');
      if (m.defense === 'intercept' && !m.counters) return prompt('intercept', 'strike', 'Break the attack', 'A hunter is in reach. Intercept now.');
      return prompt('escort', 'follow', 'Regroup', 'Stay near the flag and watch for the next hunter.');
    }
    // In an alternate match the search can last long enough for First
    // Wing to take the flag before the courier has the egg.
    const returning = r?.safe || m.egg >= 0 || (!m.story && m.signal >= 0 && m.focus < 0);
    if (returning && m.defense === 'intercept' && !m.counters && this.needs('defense')) {
      return prompt('intercept', 'strike', 'Break the attack',
        'This hunter is close. The same call now breaks the attack on your flag.');
    }
    if (this.needs('watch') || (this.firstMatch && m.signal >= 0)) {
      // Give the guards time to cross the player's view at each decoy.
      if (!m.guardsBroke && m.focus >= 0 && m.feints[m.focus] && m.signal < 0) {
        if (this.inspected[m.focus] < 0) this.inspected[m.focus] = m.time;
        if (m.time - this.inspected[m.focus] < 2.4) {
          return prompt('observe', 'follow', 'Hold your course', 'Watch their wings. Do both guards turn back to the tower?');
        }
      }
      if (m.guardsBroke && this.turnAt < 0) this.turnAt = m.time;
      if (m.clue && m.time - this.turnAt < 0.65) {
        return prompt('witness', 'follow', 'Watch the guards', 'Look for two riders banking back toward the same tower.');
      }
      if (returning && m.danger > 0.36 && m.hot && m.defense === 'intercept') {
        return prompt('guard', 'strike', 'Protect the carrier', 'First Wing is back on the flag. Break the attack before the bar fills.');
      }
      return scout(m);
    }
  }
}
