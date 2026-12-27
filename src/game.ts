import './flight.css';
import { Vector3 } from 'three';

import { roster } from './roster';
import type { Exhibit, Inspection } from './scene/inspect';
import { bondLabel } from './drake/bonds';
import { presets } from './rider';
import { Hud, clock } from './hud';
import { type Chime } from './sim/match';
import { Soundscape } from './audio';
import { Controls, type Action } from './controls';
import { bladeArt, crestRule, icon, wingArrow } from './glyphs';
import { options, commands, credits, readout, type Switch, type Slider } from './options';
import { Journal } from './progress';
import { catalogue, nextLesson } from './tutorial/catalogue';
import { Coach } from './tutorial/coach';
import { courseIds, courseMode, courseRider, type Course } from './tutorial/courses';
import { View } from './scene/view';
import { idle, STEP } from './sim/flight';
import { Sortie, summit, type Mode } from './sim/play';

const menu = document.getElementById('menu')!;
const hud = document.getElementById('hud')!;
const touch = document.getElementById('touch')!;
const button = (act: string, label: string, style = '') =>
  `<button data-act="${act}" class="${style}">${wingArrow}<span>${label}</span></button>`;
const tool = (act: string, label: string, symbol: string) =>
  `<button class="tool" aria-label="${label}" title="${label}" data-act="${act}">${symbol}</button>`;

class Game {
  private run: Sortie;
  private sound = new Soundscape();
  private input: Controls;
  private screen = '';
  private debt = 0;
  private lastTime = 0;
  private hud: Hud;
  private attempt = 0;
  private planned: Mode = 'lesson';
  private course?: Course;
  private coach!: Coach;
  private bonds = false;
  private checkpointed = false;
  private pending = 0;
  private selected = 0;
  private examining = 0;
  private display?: Inspection;
  private forming = false;
  private fromPause = false;
  private helpParent = 'title';

  constructor(private view: View, private journal: Journal) {
    this.run = new Sortie('title', view.land);
    this.sound.setVolumes(journal.data.settings);
    document.body.dataset.reduced = String(journal.data.settings.reduced);
    const unlock = () => this.sound.unlock();
    document.addEventListener('pointerdown', unlock, true);
    document.addEventListener('keydown', unlock, true);
    this.input = new Controls(journal.data.settings, a => this.action(a));
    this.hud = new Hud(this.input);
    window.addEventListener('blur', () => { if (this.screen === 'flight') this.pause(); });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.screen === 'flight') this.pause();
      this.lastTime = 0;
    });
    document.addEventListener('click', e => {
      const b = (e.target as Element).closest<HTMLElement>('[data-act]');
      if (b && !b.hasAttribute('disabled')) this.choose(b.dataset.act!);
    });
    menu.addEventListener('input', event => {
      const slider = event.target;
      if (slider instanceof HTMLInputElement && slider.dataset.pref) this.adjust(slider);
    });
    menu.addEventListener('focusin', event => {
      this.focus(this.buttons().indexOf(event.target as HTMLInputElement));
    });
    // A menu can appear under a stationary pointer. Keep the current
    // controller selection until the player moves the mouse.
    menu.addEventListener('pointermove', event => {
      if (event.pointerType === 'touch' || (!event.movementX && !event.movementY)) return;
      const target = (event.target as Element).closest<HTMLButtonElement | HTMLInputElement>('button[data-act],input[data-pref]');
      if (target && !target.classList.contains('active')) this.focus(this.buttons().indexOf(target));
    });
    this.home();
  }

  private buttons() {
    return Array.from(menu.querySelectorAll<HTMLButtonElement | HTMLInputElement>('button[data-act]:not(:disabled):not(.tool):not(.aux),input[data-pref]'));
  }

  private focus(index: number) {
    const buttons = this.buttons();
    if (index < 0 || !buttons.length) return;
    this.selected = index % buttons.length;
    if (document.activeElement instanceof HTMLInputElement && document.activeElement !== buttons[this.selected]) {
      document.activeElement.blur();
    }
    buttons.forEach((b, i) => b.classList.toggle('active', this.selected === i));
    buttons[this.selected].scrollIntoView({ block: 'nearest' });
  }

  private show(name: string, content = '') {
    this.screen = document.body.dataset.screen = name;
    this.display = undefined;
    this.forming = false;
    menu.removeAttribute('aria-busy');
    const flying = name === 'flight';
    this.input.clear();
    this.input.playing = flying;
    this.input.viewing = false;
    this.debt = 0;
    this.lastTime = 0;
    this.pending++;
    menu.hidden = flying;
    menu.innerHTML = content;
    hud.hidden = !flying;
    touch.hidden = !flying || this.input.device !== 'touch';
    this.focus(name === 'controls' ? this.buttons().findIndex(b => b.getAttribute('aria-pressed') === 'true') : 0);
  }

  private home() {
    this.course = undefined;
    this.fromPause = false;
    this.run = new Sortie('title', this.view.land);
    this.run.tick(this.input.pilot);
    this.show('title', `<section class="lobby">
      <h1 aria-label="War Games"><div class="title-over">${bladeArt}<span>War</span>${bladeArt}</div>
        <div class="title-main" data-title="GAMES">GAMES</div>${crestRule}</h1>
      <nav class="menu">${button('lesson', 'Begin', 'primary')}
        ${this.journal.data.checkpoint ? button('continue', 'Continue story') : ''}
        ${button('brief', 'First exercise')}${button('alarm', 'Final deployment')}${button('practice', 'Practice & riders')}${button('tutorials', 'Tutorials')}${button('settings', 'Settings')}</nav>
    </section><div class="tools">${tool('mute', 'Toggle sound', icon(this.journal.data.settings.muted ? 'muted' : 'sound'))}${tool('fullscreen', 'Fullscreen', icon('expand'))}</div>
      <button data-act="credits" class="unofficial aux">Unofficial fan game &nbsp; · &nbsp; Credits</button>`);
    void this.prepareMenu(0);
  }

  private tutorials(bonds = false, focus?: string) {
    this.fromPause = false;
    this.bonds = bonds;
    const data = this.journal.data;
    this.show('tutorials', catalogue(data.settings.tutorials, data.learned, bonds));
    if (focus) this.focus(this.buttons().findIndex(b => b.dataset.act === focus));
  }

  private practice() {
    this.fromPause = false;
    const i = this.journal.data.rider;
    this.run = new Sortie('title', this.view.land, i);
    this.run.tick(this.input.pilot);
    this.show('practice', `<section class="page field">
      <small>Flight field &nbsp; · &nbsp; Practice</small><h2>${presets[i].name}</h2>${crestRule}
      <p>${bondLabel(i)}</p>
      <nav class="menu">
        ${button('roster', 'Choose rider')}
        ${button('free', 'Free flight', 'primary')}
        ${button('contest', 'Alternate match')}
        ${button('formation', 'Formation passes')}
        ${button('dive', 'Dive & recover')}
        ${button('rescue', 'Rescue drill · Violet')}
        ${button('home', 'Back')}
      </nav></section>`);
    void this.prepareMenu(i);
  }

  private async prepareMenu(index: number) {
    const id = this.pending;
    this.forming = true;
    menu.setAttribute('aria-busy', 'true');
    const hint = document.getElementById('turn-hint');
    if (hint) hint.textContent = 'Loading…';
    try {
      if (!await this.view.flock.select(index) || this.pending !== id) return;
      this.forming = false;
      menu.setAttribute('aria-busy', 'false');
      if (hint) hint.textContent = this.display?.exhibit === 'portrait' ? '' :
        this.input.device === 'pad' ? 'Right stick to turn' : 'Drag to turn';
    } catch {
      if (this.pending !== id) return;
      this.show('roster-failed', `<section class="page"><h2>Rider unavailable</h2>
        <p>Part of the rider’s equipment couldn’t load. Try again when the connection returns.</p>
        <nav class="menu">${button('repeat-rider', 'Try again')}${button('home', 'Back')}</nav></section>`);
    }
  }

  private gallery(index: number, exhibit: Exhibit = 'rider', close = false) {
    const i = this.examining = (index + presets.length) % presets.length;
    if (exhibit === 'companion' && i !== 0) exhibit = 'dragon';
    this.show('roster', roster(i, exhibit, close));
    this.input.viewing = true;
    this.display = { exhibit, close };
    this.run = new Sortie('title', this.view.land, i);
    this.run.tick(this.input.pilot);
    void this.prepareMenu(i);
  }

  private chime: Chime = (cue, at) => {
    if (!at) return this.sound.play(cue);
    const p = new Vector3().copy(at).applyMatrix4(this.view.lens.camera.matrixWorldInverse);
    this.sound.play(cue, p.x / (Math.hypot(p.x, p.z) || 1), p.length());
  };

  private guiding(...courses: Course[]) {
    const { settings, learned } = this.journal.data;
    return settings.tutorials && courses.some(id => !learned.includes(id));
  }

  private brief() {
    const phone = this.input.device === 'touch', pad = this.input.device === 'pad';
    const [pass, call, attack, focus, follow] = phone ? ['Pass','Signal','Intercept','Focus','Follow'] :
      pad ? ['X','Y','A','LB','D-pad down'] : ['E','Q','Space','F','G'];
    const guide = this.guiding('formation', 'defense', 'watch', 'rescue', 'bond-0');
    this.show('brief', `<section class="page orders">
      <small>War Games &nbsp; · &nbsp; Exercise I</small><h2>Fourth vs First</h2>${crestRule}
      ${guide ? `<p>We’ll pause for each new skill. Use the highlighted control to fly on.</p>
      <div class="orders-text">
        <p><strong>Keep our flag.</strong> Follow the gold rider. Pass the flag between you to shake off First Wing.</p>
        <p><strong>Steal their egg.</strong> Watch the defenders turn, then signal the tower to your strike squad.</p>
      </div>` : `<p>Keep our flag in the air while the strike squad steals First Wing’s crystal egg.</p>
      <div class="orders-text">
        <p><strong>Protect the flag.</strong> Match the carrier’s course within 59 m. Take or pass with <kbd>${pass}</kbd>. <kbd>${attack}</kbd> breaks a close attack or draws pursuers away.</p>
        <p><strong>Find the egg.</strong> Feint at the three red watches. Two defenders will turn for the right one. Face it within 395 m and use <kbd>${call}</kbd>.</p>
        <p><kbd>${focus}</kbd> cycles the carrier and towers. Hold <kbd>${follow}</kbd> to steer toward your selection.</p>
      </div>`}
      <p class="risk">You lose if the red bar fills, you crash, you miss a rescue or three minutes run out.</p>
      <nav class="menu">${button('launch', 'Take flight', 'primary')}${button('contest', 'Alternate match')}${button('home', 'Back')}</nav>
    </section>`);
    this.sound.play('horn', -0.32, 80);
  }

  private alarm() {
    const [follow, call] = this.input.device === 'touch' ? ['Follow', 'Call'] :
      this.input.device === 'pad' ? ['D-pad down', 'Y'] : ['G', 'Q'];
    this.run = new Sortie('title', this.view.land);
    this.run.tick(this.input.pilot);
    this.sound.play('horn');
    this.show('alarm', `<section class="page orders">
      <small>War Games &nbsp; · &nbsp; Final deployment</small><h2>Night alarm</h2>${crestRule}
      <p>Command is simulating a collapse of the wards and attacks along the border.</p>
      <div class="orders-text"><p><strong>Fourth Wing &nbsp; · &nbsp; Southeast</strong></p>
        <p>Fly with Xaden beyond the wards to establish headquarters at Athebyne.</p>
        <p>Hold <kbd>${follow}</kbd> for the route. Use <kbd>${call}</kbd> to hail a flier or the garrison when you draw near.</p></div>
      <p class="risk">This is a scored exercise. Report to the outpost.</p>
      <nav class="menu">${button('night', 'Fly southeast', 'primary')}${this.journal.data.arrived ? button('choice', 'Replay decision') : ''}${button('home', 'Back')}</nav>
    </section>`);
    void this.prepareMenu(0);
  }

  private choice() {
    const data = this.journal.data;
    data.arrived = true;
    data.checkpoint = 'choice';
    this.journal.save();
    this.show('choice', `<section class="page orders">
      <small>Athebyne &nbsp; · &nbsp; Sealed orders</small><h2>The empty post</h2>${crestRule}
      <p>Fourth Wing has new orders. Below the ridge, four venin are closing on Resson.</p>
      <div class="orders-text"><p><strong>Report to Eltuval.</strong> Reach the new headquarters in 67 seconds to stay in the War Games. The fliers will defend the town alone.</p>
        <p><strong>Defend Resson.</strong> Forfeit the exercise and protect the road into the mine. The people and the danger are real.</p></div>
      <p class="risk">Your decision is saved here. You can return to it after either flight.</p>
      <nav class="menu">${button('defend', 'Defend Resson', 'primary')}${button('eltuval', 'Report to Eltuval')}</nav>
    </section>`);
  }

  private defense() {
    const [lure, blade, fire, bolt, follow] = this.input.device === 'touch' ? ['Draw', 'Blade', 'Fire', 'Bolt', 'Follow'] :
      this.input.device === 'pad' ? ['X', 'Y', 'A', 'RB', 'D-pad down'] : ['E', 'Q', 'Space', 'T', 'G'];
    this.show('defense', `<section class="page orders">
      <small>Beyond the wards &nbsp; · &nbsp; No score</small><h2>Hold the road</h2>${crestRule}
      <p>Three columns are running for the mine. The gryphon fliers are with you.</p>
      ${this.guiding('battle') ? `<div class="orders-text">
        <p><strong>Protect the road.</strong> Draw wyverns away from the people below. Fire can scatter them.</p>
        <p><strong>Watch the roofs.</strong> Kill the venin with lightning or alloy blades to bring their wyverns down.</p>
      </div>` : `<div class="orders-text">
        <p><strong>Draw wyverns off the road</strong> with <kbd>${lure}</kbd>. Bank hard, surge or breathe fire with <kbd>${fire}</kbd> to escape.</p>
        <p><strong>Dragonfire cannot kill venin.</strong> Hold <kbd>${follow}</kbd> to face a roof. Use <kbd>${bolt}</kbd> for lightning or <kbd>${blade}</kbd> to signal an alloy strike.</p>
      </div>`}
      <p class="risk">Defeat all four venin. Lose two columns or fall in battle and the road is lost.</p>
      <nav class="menu">${button('resson', 'Fly to Resson', 'primary')}${button('choice', 'Back')}</nav>
    </section>`);
  }

  private async start(mode: Mode, retry = false, course?: Course) {
    this.planned = mode;
    this.course = course;
    const data = this.journal.data;
    if (!course && (mode === 'match' || mode === 'contest') && !retry) {
      this.attempt = (this.journal.data.seed * 1664525 + 1013904223) >>> 0;
      if (this.attempt % 3 === this.journal.data.seed % 3) this.attempt++;
      this.journal.data.seed = this.attempt;
      if (mode === 'match') {
        data.storySeed = this.attempt;
        data.checkpoint = 'match';
        delete data.rescue;
      }
      this.journal.save();
    }
    if (!course && (mode === 'night' || mode === 'choice' || mode === 'eltuval' || mode === 'resson')) {
      data.checkpoint = mode;
      delete data.rescue;
      this.journal.save();
    }
    if (!course && mode === 'resson') {
      if (!retry) data.seed = (data.seed * 1664525 + 1013904223) >>> 0;
      if (!retry) data.storySeed = data.seed;
      this.attempt = data.storySeed ?? data.seed;
      this.journal.save();
    }
    if (!course && mode === 'match' && retry) this.attempt = data.storySeed ?? this.attempt;
    const resume = !course && mode === 'match' && retry ? data.rescue : undefined;
    const rider = course ? courseRider(course, data.rider) : ['free', 'contest', 'formation', 'dive'].includes(mode) ? data.rider : 0;
    // Tutorial replays use their own repeatable setup, including a decoy first watch.
    const run = new Sortie(mode, this.view.land, rider, course ? 1 : resume?.seed ?? this.attempt, this.chime);
    if (resume) run.match?.restore(resume);
    this.checkpointed = !!resume;
    this.show('loading', '<section class="page"><small>Fourth Wing</small><h2>Forming up</h2>' + crestRule + '</section>');
    const request = this.pending;
    try {
      const squad = run.match?.units.filter(m => m.visible || run.match?.story) ?? run.border?.riders ?? run.battle?.riders ?? [];
      await Promise.all([this.view.flock.select(run.f.index), this.view.flock.prepare(squad.map(m => m.index))]);
      if (request !== this.pending) return;
      await this.view.ready(run, data.settings.reduced);
      if (request !== this.pending) return;
      this.run = run;
      this.coach = new Coach(run, course, data.settings.tutorials, data.learned, id => this.journal.learn(id),
        mode === 'match' && !data.victory);
      if (run.border?.isChoice) return this.choice();
      this.resume();
    } catch (e) {
      console.warn(e);
      if (request === this.pending) this.show('failed', `<section class="page"><h2>Flight interrupted</h2>
        <p>Part of the squad couldn’t load. Check your connection and retry.</p><nav class="menu">
        ${button('retry', 'Try again')}${button('home', 'Main menu')}</nav></section>`);
    }
  }

  private settings() {
    this.show('settings', options(this.journal.data.settings, this.journal.memory));
  }

  private saveOptions() {
    const s = this.journal.data.settings;
    document.body.dataset.reduced = String(s.reduced);
    this.sound.setVolumes(s);
    this.journal.save();
    const note = document.getElementById('save-note');
    if (this.journal.memory && note) note.textContent = 'Storage unavailable. Changes last until you reload.';
  }

  private adjust(slider: HTMLInputElement) {
    const pref = slider.dataset.pref as Slider;
    this.journal.data.settings[pref] = Number(slider.value) / 100;
    slider.nextElementSibling!.textContent = slider.value + '%';
    this.saveOptions();
  }

  private toggle(key: Switch, direction = 1) {
    const s = this.journal.data.settings;
    if (key === 'quality') {
      const qualities = ['auto', 'high', 'low'] as const;
      s.quality = qualities[(qualities.indexOf(s.quality) + direction + 3) % 3];
      this.view.qualityMode(s.quality);
    } else s[key] = !s[key];
    if (key === 'tutorials' && this.fromPause && !this.course) this.coach.toggle(s.tutorials);
    menu.querySelector(`[data-act="opt-${key}"] strong`)!.textContent = readout(s, key);
    this.saveOptions();
  }

  private closePanel() {
    if (this.screen !== 'settings' && this.helpParent === 'settings') return this.settings();
    if (this.fromPause) return this.pause();
    this.home();
  }

  private resume() {
    this.fromPause = false;
    this.show('flight');
    this.hud.mount(this.run);
    this.updateCoach();
  }

  private updateCoach() {
    this.coach.update(this.input.pilot, this.input.look, this.input.device === 'touch');
  }

  private get training() {
    return ['free', 'contest', 'formation', 'dive', 'rescue'].includes(this.run.mode);
  }

  private pause() {
    this.fromPause = true;
    const help = this.course ? button('all-lessons', 'All tutorials') :
      button('coach', this.coach.current ? 'Hide tips this flight' : 'Guide this flight');
    this.show('pause', `<section class="page"><small>Fourth Wing</small><h2>Paused</h2>${crestRule}
      <nav class="menu">${button('resume', 'Resume')}${help}${button('controls', 'Flight controls')}${button('settings', 'Settings')}${button('retry', this.course ? 'Restart tutorial' : 'Retry checkpoint')}${this.run.match?.story && this.journal.data.rescue ? button('restart', 'Restart match') : ''}${!this.course && this.training ? button('practice', 'Practice') : ''}${button('home', 'Main menu')}</nav></section>`);
  }

  private results() {
    const r = this.run.result!;
    const s = this.run.match;
    this.sound.play(r.won ? 'victory' : 'loss');
    if (this.course) {
      const next = r.won && nextLesson(this.course, this.journal.data.learned);
      this.show('debrief', `<section class="page lesson-result"><small>Tutorial &nbsp; · &nbsp; ${r.won ? 'Complete' : 'Try again'}</small>
        <h2>${r.title}</h2>${crestRule}<p>${r.event}</p><p>${r.detail}</p>
        <nav class="menu">
          ${next ? button('learn-' + next.id, 'Next · ' + next.name, 'primary') : ''}
          ${r.won ? button('all-lessons', 'All tutorials', next ? '' : 'primary') : ''}
          ${button('retry', 'Replay lesson', r.won ? '' : 'primary')}${r.won ? '' : button('all-lessons', 'All tutorials')}
          ${button('home', 'Main menu')}</nav></section>`);
      return;
    }
    if (s?.story && !r.won && (s.seconds <= 0 || r.title === 'Flag captured')) this.journal.restartMatch();
    if (s && r.won && !s.drill && !s.practice) {
      const data = this.journal.data;
      if (s.story) {
        data.victory = true;
        delete data.rescue;
        data.checkpoint = 'night';
      }
      if (!data.best || data.best > s.time) data.best = s.time;
      this.journal.save();
    }
    const route = this.run.mode === 'eltuval' || this.run.mode === 'resson';
    if (route && r.won) {
      const data = this.journal.data;
      if (!data.endings.includes(this.run.mode)) data.endings.push(this.run.mode);
      data.checkpoint = 'choice';
      this.journal.save();
    }
    const fight = this.run.battle;
    const recap = fight ? `<div class="recap"><span><small>Evacuated</small>${fight.saved} / 3</span>
      <span><small>Drawn off</small>${fight.drawn}</span><span><small>Venin left</small>${fight.alive}</span></div>` :
      s && !s.drill && !s.practice ? `<div class="recap"><span><small>Time</small>${clock(s.time)}</span>
      <span><small>Handoffs</small>${s.passes}</span><span><small>Intercepts</small>${s.counters}</span></div>` : '';
    this.show('debrief', `<section class="page"><small>Flight report</small><h2>${r.title}</h2>${crestRule}
      <p>${r.event}</p><p>${r.detail}</p>${recap}<nav class="menu">
      ${s?.story && r.won ? button('alarm', 'Final deployment', 'primary') : ''}
      ${route ? button('choice', 'Replay decision') : ''}
      ${s?.story && r.won ? '' : button('retry', 'Retry checkpoint')}
      ${!this.course && this.training ? button('practice', 'Practice') : ''}
      ${s && !s.drill && !s.practice ? button(s.story ? 'launch' : 'contest', 'New exercise') : ''}${button('home', 'Main menu')}</nav></section>`);
  }

  private choose(act: string) {
    this.sound.play('click');
    if (act.startsWith('learn-')) {
      const course = courseIds.find(id => id === act.slice(6));
      if (course) return this.start(courseMode(course), false, course);
    }
    if (act.startsWith('opt-')) return this.toggle(act.slice(4) as Switch);
    if (act.startsWith('device-')) return this.show('controls', commands(act.slice(7) as Controls['device'], this.journal.data.settings.invert));
    if (act.startsWith('rider-')) return this.gallery(Number(act.slice(6)), this.display?.exhibit);
    if (act.startsWith('view-')) return this.gallery(this.examining, act.slice(5) as Exhibit);
    switch (act) {
      case 'tutorials': return this.tutorials();
      case 'choose-power': return this.tutorials(true);
      case 'close-bonds': return this.tutorials(false, 'choose-power');
      case 'close-tutorials': return this.home();
      case 'all-lessons': return this.tutorials(!!this.course?.startsWith('bond-'), 'learn-' + this.course);
      case 'toggle-tutorials':
        this.journal.data.settings.tutorials = !this.journal.data.settings.tutorials;
        this.journal.save();
        return this.tutorials(false, 'toggle-tutorials');
      case 'skip-tip': this.coach.skip(); return;
      case 'coach': this.coach.toggle(!this.coach.current); return this.resume();
      case 'settings': return this.settings();
      case 'controls': this.helpParent = this.screen; return this.show('controls', commands(this.input.device, this.journal.data.settings.invert));
      case 'credits': this.helpParent = this.screen; return this.show('credits', credits());
      case 'close-options': case 'close-controls': case 'close-credits': return this.closePanel();
      case 'roster': return this.gallery(this.journal.data.rider);
      case 'repeat-rider': return this.gallery(this.examining);
      case 'prev-rider': case 'next-rider': return this.gallery(this.examining + (act === 'prev-rider' ? -1 : 1), this.display?.exhibit);
      case 'zoom': return this.gallery(this.examining, this.display?.exhibit, !this.display?.close);
      case 'select':
        this.journal.data.rider = this.examining;
        this.journal.save();
        return this.practice();
      case 'mute': {
        const s = this.journal.data.settings;
        s.muted = !s.muted;
        this.sound.setVolumes(s);
        this.journal.save();
        document.querySelector('[data-act="mute"]')!.innerHTML = icon(s.muted ? 'muted' : 'sound');
        return;
      }
      case 'brief': return this.brief();
      case 'alarm': return this.alarm();
      case 'defend': return this.defense();
      case 'night': case 'choice': case 'eltuval': case 'resson': return this.start(act);
      case 'launch': return this.start('match');
      case 'continue': {
        const point = this.journal.data.checkpoint;
        this.attempt = this.journal.data.seed;
        if (point === 'night') return this.alarm();
        if (point === 'choice' || point === 'eltuval' || point === 'resson') return this.start(point, true);
        return this.start(point === 'lesson' ? 'lesson' : 'match', true);
      }
      case 'practice': return this.practice();
      case 'contest': case 'rescue': case 'formation': case 'dive': return this.start(act);
      case 'lesson': case 'free': return this.start(act);
      case 'fullscreen': return document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.();
      case 'pause': return this.pause();
      case 'resume': return this.resume();
      case 'restart': this.journal.restartMatch(); return this.start('match', true);
      case 'retry': return this.start(this.planned, true, this.course);
      case 'home': return this.home();
      case 'skip':
        if (this.course) return this.tutorials(false, 'learn-' + this.course);
        this.journal.data.lesson = true;
        this.journal.save();
        return this.brief();
    }
  }

  private action(a: Action) {
    if (this.input.device === 'pad') this.sound.unlock();
    if (this.screen === 'flight') {
      if (a === 'back' || a === 'pause') return this.pause();
      if (a === 'retry') return this.start(this.run.mode, true, this.course);
      if (a === 'skip-tip' || a === 'right' && this.input.device === 'pad') return this.coach.skip();
      if (this.run.mode === 'lesson' && (a === 'accept' || a === 'strike' && this.input.device === 'pad')) return this.choose('skip');
      if (!this.coach.accepts(a)) return;
      if (a === 'pass' || a === 'strike' || a === 'power' || a === 'target' || a === 'signal' || a === 'land') {
        this.run.command(a);
      }
      if (a === 'center') {
        this.input.look.x = this.input.look.y = 0;
        this.view.recenter();
      }
      this.updateCoach();
      return;
    }
    if (this.screen === 'settings' && (a === 'left' || a === 'right')) {
      const active = this.buttons()[this.selected];
      const sign = a === 'left' ? -1 : 1;
      if (active instanceof HTMLInputElement) {
        active.value = String(Number(active.value) + 5 * sign);
        this.adjust(active);
      } else if (active.dataset.act?.startsWith('opt-')) this.toggle(active.dataset.act.slice(4) as Switch, sign);
      return;
    }
    if (this.screen === 'roster') {
      if (a === 'back') return this.practice();
      if (a === 'left' || a === 'right') return this.choose(a === 'left' ? 'prev-rider' : 'next-rider');
    }
    if (a === 'retry' && ['pause', 'debrief', 'failed'].includes(this.screen)) return this.choose('retry');
    if (a === 'back' || a === 'pause') {
      if (['settings', 'controls', 'credits'].includes(this.screen)) this.closePanel();
      else if (this.screen === 'pause') this.resume();
      else if (this.screen === 'tutorials' && this.bonds) this.tutorials(false, 'choose-power');
      else if (this.screen === 'debrief' && this.course) this.choose('all-lessons');
      else if (this.screen !== 'title') this.home();
      return;
    }
    const buttons = this.buttons();
    if (a === 'accept') buttons[this.selected]?.click();
    else if (a === 'next' || a === 'prev') this.focus(this.selected + buttons.length + (a === 'prev' ? -1 : 1));
  }

  frame = (now: number) => {
    const elapsed = this.lastTime ? (now - this.lastTime) / 1000 : 0;
    const dt = Math.min(0.1, elapsed);
    this.lastTime = now;
    const before = this.run.time - summit;
    this.input.poll(dt);
    const playing = this.screen === 'flight';
    const alarm = this.screen === 'alarm';
    if (!this.forming && (playing || this.screen === 'practice' || this.screen === 'title' ||
        this.screen === 'roster' || this.screen === 'choice' || alarm)) {
      if (playing) this.updateCoach();
      if (playing && this.coach.waiting) this.debt = 0;
      else this.debt += dt;
      while (this.debt >= STEP && !this.run.result) {
        this.debt -= STEP;
        if (playing) this.coach.tick(this.input.pilot, STEP);
        this.run.tick(this.input.pilot);
        const s = this.run.match;
        if (!this.checkpointed && s?.story && s.rescue?.phase === 'attack') {
          this.checkpointed = true;
          this.journal.saveRescue(s.checkpoint());
        }
      }
      if (playing) this.updateCoach();
      this.view.adapt(elapsed);
      this.view.render(this.run, dt, this.input.look, this.journal.data.settings.reduced, alarm, this.display);
      if (this.run.result) this.results();
      else if (playing && this.run.border?.isChoice) this.choice();
      else if (playing && this.coach.finishLesson) this.choose('skip');
      else if (playing) this.hud.paint(this.run, this.view.lens.camera, this.journal.data.settings.invert, this.coach);
    }
    const { f, time, launching } = this.run;
    if (launching) {
      if (before < 0.48 && time >= summit + 0.48) this.sound.play('mount');
      if (before < 2.15 && time >= summit + 2.15) this.sound.play('flag', -0.52, 4);
      if (before < 5.16 && time >= summit + 5.16) this.sound.play('takeoff');
    }
    this.sound.update(dt, { mood: this.screen === 'title' ? 'title' :
      this.run.result ? this.run.result.won && !this.run.battle ? 'victory' : 'grief' : this.run.match || this.run.battle ? 'battle' :
      this.run.border || alarm ? 'night' : 'flight', paused: this.screen === 'pause' || (this.fromPause && ['settings', 'credits', 'controls'].includes(this.screen)),
      stopped: playing && (!!this.run.match?.rescue?.stopped || !!this.run.battle?.stopped), speed: f.speed, bank: f.roll, power: f.power, phase: f.beat, airborne: !f.grounded && (playing || this.screen === 'title') && (!launching || time > summit + 5.89) });
    requestAnimationFrame(this.frame);
  };
}

export async function createGame(canvas: HTMLCanvasElement, progress: (n: number) => void) {
  const journal = new Journal();
  const view = await View.create(canvas, progress, journal.data.settings.quality);
  progress(0.87);
  // A new player sees two views of the course before leaving the summit.
  // Upload those meshes under the loader, before the score starts.
  if (!journal.data.lesson && !journal.data.checkpoint) {
    const opening = new Sortie('lesson', view.land);
    view.render(opening, 0, { x: 0, y: 0, z: 0 }, journal.data.settings.reduced);
    while (opening.time < summit + 0.1) opening.tick(idle);
    await view.ready(opening, journal.data.settings.reduced);
  }
  const game = new Game(view, journal);
  game.frame(performance.now());
  progress(0.97);
  view.flock.prepare([8, 1, 10]).catch(() => {});
  await document.fonts.ready;
}
