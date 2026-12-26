import type { Action } from '../controls';
import type { Pilot } from '../sim/flight';
import type { Result, Sortie } from '../sim/play';
import { BattleLesson } from './battle';
import type { Course } from './courses';
import { ExerciseLesson } from './exercise';
import { borderStep, FirstFlight, landingStep } from './flight';
import { holding, prompt, type Prompt } from './prompt';

const finished = (title: string, event: string, detail: string): Result => ({ won: true, title, event, detail });

// Lessons read the live sortie. They can hold its clock but never synthesize
// a command, award an objective or spend a player’s story checkpoint.
export class Coach {
  current?: Prompt;
  waiting = false;
  finishLesson = false;
  private skipped = new Set<string>();
  private mastered: Set<Course>;
  private first = new FirstFlight();
  private exercise: ExerciseLesson;
  private battle = new BattleLesson();
  private landed = false;
  private attempted = false;

  constructor(readonly run: Sortie, readonly course: Course | undefined, public enabled: boolean,
    learned: Course[], private remember: (course: Course) => void, firstMatch = false) {
    this.mastered = new Set(learned);
    if (course) {
      this.enabled = true;
      this.mastered.delete(course);
    }
    if (course === 'rescue' && run.match?.rescue) run.match.rescue.practiceStrike = true;
    // Start Retrieval beyond ordinary handoff range so the extra reach matters.
    if (course === 'bond-1') run.f.x = run.match!.carrier.x - 79;
    this.exercise = new ExerciseLesson(course, this.needs, this.learn, firstMatch);
  }

  private needs = (course: Course) => this.enabled && (!this.course || this.course === course) && !this.mastered.has(course);

  private learn = (course: Course) => {
    if (this.course && this.course !== course || this.mastered.has(course)) return;
    this.mastered.add(course);
    this.remember(course);
  };

  toggle(on: boolean) {
    this.enabled = on;
    this.skipped.clear();
    if (on) this.mastered.clear();
    this.current = undefined;
    this.waiting = false;
  }

  skip() {
    const p = this.current;
    if (!p) return;
    this.skipped.add(p.id);
    this.waiting = false;
    this.current = undefined;
  }

  accepts(action: Action) {
    if (this.waiting && this.current?.control !== action) {
      const b = this.run.battle;
      return action === 'target' && this.current?.control === 'follow' && !!b?.acceptsCommands && !b.ambush && !b.stopped;
    }
    if (action === 'center') this.first.centered = this.current?.id === 'center';
    if (action === 'land') this.attempted = true;
    return true;
  }

  tick(input: Pilot, dt: number) {
    if (this.current?.id === 'brake') this.first.tick(input, dt);
  }

  private lesson(look: { x: number; y: number }, touch: boolean) {
    const s = this.run;
    if (s.mode === 'lesson') {
      const p = this.needs('basics') && !s.launching ? this.first.step(s, look, touch, this.skipped) : undefined;
      if (s.goal >= 4 && !p) {
        if (this.course || !this.skipped.size) this.learn('basics');
        if (this.course) s.result = finished('First flight', 'You banked, dived and climbed clear of the cliff.',
          'Use short bursts of speed on the straights and brake before tight turns.');
        else this.finishLesson = true;
      }
      return p;
    }
    if (s.landing) {
      if (s.landing.grounded) this.landed = true;
      if (this.landed && s.landing.phase === 'flight') {
        this.learn('landing');
        if (this.course) s.result = finished('Back in the air', 'You set down on the summit and took off again.',
          'In free flight you can cancel the approach or go around during the flare.');
        return;
      }
      if (this.needs('landing')) return landingStep(s, !!this.course, this.attempted);
    }
    if (s.dive && this.needs('dive')) return s.dive.pulling ?
      prompt('recover', 'lift', 'Pull up now', 'Climb above the training floor. Hold until your wings level out.') :
      prompt('drop', 'dive', 'Power dive', 'Dive straight for 72 m. Reach 37 m/s before the second horn.');
    if (s.match) {
      const p = this.exercise.step(s.match, this.skipped);
      if (this.course && this.exercise.result) s.result = this.exercise.result;
      return p;
    }
    if (s.border) {
      if (s.border.isChoice) {
        this.learn('night');
        if (this.course) s.result = finished('Orders received', 'You crossed the wards and reached Athebyne.',
          'In the story, choose between racing to headquarters and defending the road.');
      }
      if (this.needs(s.mode === 'eltuval' ? 'report' : 'night')) return borderStep(s.border);
    }
    if (s.battle && this.needs('battle')) return this.battle.step(s.battle, this.skipped);
  }

  private completed() {
    const s = this.run;
    if (!s.result?.won) return;
    if (s.dive) this.learn('dive');
    if (s.mode === 'eltuval') this.learn('report');
    if (s.mode === 'resson') this.learn('battle');
    if (s.match?.eggCarrier) this.learn('watch');
    if (s.match?.rescue?.safe) this.learn('rescue');
  }

  private correction(step: Prompt, input: Pilot) {
    const { lift, turn } = input;
    if (step.id === 'guide-fork') {
      const horizontal = step.control === 'left' || step.control === 'right';
      if (Math.abs(horizontal ? lift : turn) > 0.26) return 'Move along just one axis at a time to keep the spark on course.';
      return;
    }
    if (step.control === 'follow' && input.follow && (turn || lift)) {
      return 'Release the steering controls while following so your dragon can line up.';
    }
    if (step.control === 'turn' && turn && Math.abs(turn) < 0.4) {
      return 'Push farther to one side. Hold there until the wings bank.';
    }
    if (step.control !== 'lift' && step.control !== 'dive') return;
    const amount = step.control === 'dive' ? -lift : lift;
    if (amount < 0) return 'Change direction now. Release the previous control and reverse the pitch.';
    if (!amount) return;
    if (Math.abs(turn) > 0.18) return 'Move the stick straight up or down without turning.';
    if (amount < 0.55) return 'Push the stick farther in the indicated direction. The clock can wait.';
  }

  update(input: Pilot, look: { x: number; y: number }, touch: boolean) {
    const s = this.run;
    if (!this.enabled) {
      this.finishLesson = s.mode === 'lesson' && s.goal >= 4;
      return;
    }
    let step = s.result ? undefined : this.lesson(look, touch);
    if (step && s.f.warning && !s.landing?.active && !s.border?.waiting &&
        (!s.battle || s.battle.airborne) && (!s.match?.rescue || s.match.rescue.airborne)) {
      step = prompt('clear-ridge', 'lift', 'Pull up', 'The ground is rising ahead. Climb until the warning clears.');
    }
    if (s.result) this.completed();
    this.current = step && !this.skipped.has(step.id) ? step : undefined;
    const hint = this.current?.wait ? this.correction(this.current, input) : undefined;
    if (this.current && hint) this.current = { ...this.current, detail: hint };
    this.waiting = !!this.current?.wait && (!!hint || !holding(this.current.control, input, look));
  }
}
