import { Soundscape } from './audio';
import { Controls, type Action } from './controls';
import { bladeArt, crestRule, icon, wingArrow } from './glyphs';
import { Journal } from './progress';
import { View } from './scene/view';
import { STEP } from './sim/flight';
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
  private label = '';
  private selected = 0;

  constructor(private view: View, private journal: Journal) {
    this.run = new Sortie('title', view.land);
    this.sound.setVolumes(journal.data.settings);
    const unlock = () => this.sound.unlock();
    document.addEventListener('pointerdown', unlock, true);
    document.addEventListener('keydown', unlock, true);
    this.input = new Controls(journal.data.settings, a => this.action(a));
    window.addEventListener('blur', () => { if (this.screen === 'flight') this.pause(); });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.screen === 'flight') this.pause();
      this.lastTime = 0;
    });
    document.addEventListener('click', e => {
      const b = (e.target as Element).closest<HTMLElement>('[data-act]');
      if (b && !b.hasAttribute('disabled')) this.choose(b.dataset.act!);
    });
    menu.addEventListener('pointerover', event => {
      const target = (event.target as Element).closest<HTMLButtonElement>('button[data-act]');
      if (target) this.focus(this.buttons().indexOf(target));
    });
    this.home();
  }

  private buttons() {
    return Array.from(menu.querySelectorAll<HTMLButtonElement>('button[data-act]:not(:disabled):not(.tool)'));
  }

  private focus(index: number) {
    const buttons = this.buttons();
    if (index < 0 || !buttons.length) return;
    this.selected = index % buttons.length;
    buttons.forEach((b, i) => b.classList.toggle('active', this.selected === i));
    buttons[this.selected].scrollIntoView({ block: 'nearest' });
  }

  private show(name: string, content = '') {
    this.screen = document.body.dataset.screen = name;
    const flying = name === 'flight';
    this.input.clear();
    this.input.playing = flying;
    this.input.viewing = false;
    this.debt = 0;
    this.lastTime = 0;
    this.label = '';
    menu.hidden = flying;
    menu.innerHTML = content;
    hud.hidden = !flying;
    touch.hidden = !flying || this.input.device !== 'touch';
    this.focus(0);
  }

  private home() {
    this.run = new Sortie('title', this.view.land);
    this.run.tick(this.input.pilot);
    this.show('title', `<section class="lobby">
      <h1 aria-label="War Games"><div class="title-over">${bladeArt}<span>War</span>${bladeArt}</div>
        <div class="title-main" data-title="GAMES">GAMES</div>${crestRule}</h1>
      <nav class="menu">${button('lesson', 'Begin', 'primary')}${button('free', 'Free flight')}</nav>
    </section><div class="tools">${tool('mute', 'Toggle sound', icon(this.journal.data.settings.muted ? 'muted' : 'sound'))}${tool('fullscreen', 'Fullscreen', icon('expand'))}</div>`);
  }

  private start(mode: Mode) {
    this.run = new Sortie(mode, this.view.land);
    this.view.recenter();
    this.resume();
  }

  private resume() {
    this.show('flight');
    hud.innerHTML = `<div class="top-left"><span class="diamond">IV</span><div><small id="area"></small>
      <strong id="objective"></strong></div></div>
      <div class="top-right">${tool('pause', 'Pause', icon('pause'))}</div>
      <div id="advice"></div><div class="gauge"><small id="speed"></small><div><i></i></div><small id="height"></small></div>
      <button class="skip" data-act="skip">Skip lesson ›</button>`;
    touch.innerHTML = `<div id="stick" data-control="stick"><i id="nub"></i></div>
      <div id="right-pad"><button data-control="brake">Brake</button><button data-control="dash">Surge</button></div>`;
    this.updateHud();
  }

  private pause() {
    this.show('pause', `<section class="page"><small>Fourth Wing</small><h2>Paused</h2>${crestRule}
      <nav class="menu">${button('resume', 'Resume')}${button('retry', 'Retry checkpoint')}${button('home', 'Main menu')}</nav></section>`);
  }

  private results() {
    const r = this.run.result!;
    this.show('debrief', `<section class="page"><small>Flight report</small><h2>${r.title}</h2>${crestRule}
      <p>${r.event} ${r.detail}</p><nav class="menu">${button('retry', 'Retry checkpoint')}${button('home', 'Main menu')}</nav></section>`);
  }

  private choose(act: string) {
    this.sound.play('click');
    switch (act) {
      case 'mute': {
        const s = this.journal.data.settings;
        s.muted = !s.muted;
        this.sound.setVolumes(s);
        this.journal.save();
        document.querySelector('[data-act="mute"]')!.innerHTML = icon(s.muted ? 'muted' : 'sound');
        return;
      }
      case 'lesson': case 'free': return this.start(act);
      case 'fullscreen': return document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.();
      case 'pause': return this.pause();
      case 'resume': return this.resume();
      case 'retry': return this.start(this.run.mode);
      case 'home': return this.home();
      case 'skip': this.journal.data.lesson = true; this.journal.save(); return this.start('free');
    }
  }

  private action(a: Action) {
    if (this.screen === 'flight') {
      if (a === 'back' || a === 'pause') return this.pause();
      if (a === 'retry') return this.start(this.run.mode);
      if (a === 'center') {
        this.input.look.x = this.input.look.y = 0;
        this.view.recenter();
      }
      if (a === 'accept' && this.run.mode === 'lesson') this.choose('skip');
      return;
    }
    if (a === 'retry' && this.screen !== 'title') return this.choose('retry');
    if (a === 'back' || a === 'pause') {
      if (this.screen === 'pause') this.resume();
      else if (this.screen !== 'title') this.home();
      return;
    }
    const buttons = this.buttons();
    if (a === 'accept') buttons[this.selected]?.click();
    else if (a === 'next' || a === 'prev') this.focus(this.selected + buttons.length + (a === 'prev' ? -1 : 1));
  }

  private updateHud() {
    const { f, goal, launching, mode } = this.run;
    const lesson = mode === 'lesson';
    const mobile = this.input.device === 'touch';
    const pad = this.input.device === 'pad';
    const id = [goal, launching, mode, mobile, pad, f.edge, f.warning].join(',');
    if (this.label !== id) {
      this.label = id;
      hud.classList.toggle('cinematic', launching);
      touch.hidden = !mobile || launching;
      hud.querySelector<HTMLElement>('.skip')!.hidden = !lesson;
      const lessonText = mobile ? ['Move the left stick sideways to bank', 'Push forward to dive', 'Pull back to climb', 'Hold Surge for a stronger downstroke'] :
        pad ? ['Tilt the left stick to bank', 'Push forward to dive', 'Pull back to climb', 'Hold RT to surge'] :
          ['A / D   Bank into a turn', 'W   Pitch down to dive', 'S   Pull out and climb', 'Shift   Surge'];
      document.getElementById('area')!.textContent = lesson ? 'Flight lesson' : 'Basgiath';
      document.getElementById('objective')!.textContent = lesson ? ['Bank', 'Dive', 'Climb', 'Surge'][goal] : 'Free flight';
      const text = f.warning ? 'Pull up' : f.edge ? 'Turning back into the valley' :
        lesson ? lessonText[goal] : this.run.time < 9 ? mobile ? 'Drag the sky to look around' : pad ? 'Right stick   Look around' : 'A / D  Bank    ·    W / S  Dive & climb    ·    Shift  Surge' : '';
      const advice = document.getElementById('advice')!;
      advice.textContent = text;
      advice.classList.toggle('warning', f.warning);
    }
    document.getElementById('speed')!.textContent = Math.round(f.speed) + ' m/s';
    document.getElementById('height')!.textContent = Math.max(0, Math.round(f.clearance)) + ' m  clear';
    hud.querySelector<HTMLElement>('.gauge i')!.style.width = (100 * f.effort) + '%';
  }

  frame = (now: number) => {
    const elapsed = this.lastTime ? (now - this.lastTime) / 1000 : 0;
    const dt = Math.min(0.1, elapsed);
    this.lastTime = now;
    const before = this.run.time - summit;
    this.input.poll(dt);
    const playing = this.screen === 'flight';
    if (playing || this.screen === 'title') {
      this.debt += dt;
      while (this.debt >= STEP && !this.run.result) {
        this.debt -= STEP;
        this.run.tick(this.input.pilot);
      }
      if (this.run.result) this.results();
      else if (playing && this.run.goal === 4) this.choose('skip');
      else if (playing) this.updateHud();
      this.view.render(this.run, dt, this.input.look, this.journal.data.settings.reduced);
      this.view.adapt(elapsed);
    }
    const { f, time, launching } = this.run;
    if (launching) {
      if (before < 0.48 && time >= summit + 0.48) this.sound.play('mount');
      if (before < 2.15 && time >= summit + 2.15) this.sound.play('flag', -0.52, 4);
      if (before < 5.16 && time >= summit + 5.16) this.sound.play('takeoff');
    }
    this.sound.update(dt, { mood: this.screen === 'title' ? 'title' : 'flight', paused: this.screen === 'pause',
      speed: f.speed, bank: f.roll, power: f.power, phase: f.beat, airborne: !launching || time > summit + 5.89 });
    requestAnimationFrame(this.frame);
  };
}

export async function createGame(canvas: HTMLCanvasElement, progress: (n: number) => void) {
  const journal = new Journal();
  const view = await View.create(canvas, progress, journal.data.settings.quality);
  progress(0.87);
  const game = new Game(view, journal);
  game.frame(performance.now());
  progress(0.97);
  view.flock.prepare([8, 1, 10]).catch(() => {});
  await document.fonts.ready;
}
