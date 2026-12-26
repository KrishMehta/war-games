import { Vector3, type PerspectiveCamera } from 'three';

import type { Controls } from './controls';
import { icon } from './glyphs';
import { clamp, wrap } from './sim/course';
import { distance, towers } from './sim/land';
import { skills, type Match, type Marker } from './sim/match';
import type { Sortie } from './sim/play';

const hud = document.getElementById('hud')!;
const touch = document.getElementById('touch')!;
const marker = new Vector3();
const read = (id: string) => document.getElementById(id)!;
function write(id: string, value: string) {
  const node = read(id);
  if (node.textContent !== value) node.textContent = value;
}
export function clock(seconds: number) {
  const s = Math.ceil(seconds);
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}

const touchKey = (command: string, label: string) => `<button data-control="${command}">${label}</button>`;
const keys = {
  keys: { power: 'T', strike: 'Space', pass: 'E', signal: 'Q', target: 'F', follow: 'G', lift: 'S', dive: 'W', surge: 'Shift', turn: 'A / D' },
  pad: { power: 'RB', strike: 'A', pass: 'X', signal: 'Y', target: 'LB', follow: '↓', lift: 'Pull back', dive: 'Push forward', surge: 'RT', turn: 'Left stick' },
  touch: { power: 'Power', strike: 'Intercept', pass: 'Pass', signal: 'Signal', target: 'Focus', follow: 'Follow', lift: 'Pull back', dive: 'Push forward', surge: 'Surge', turn: 'Left stick' }
};

export class Hud {
  private marks: HTMLDivElement[] = [];
  private previous = '';
  private lastPaint = -1;
  private lastMarks: Marker[] = [];
  constructor(private input: Controls) {}

  mount(run: Sortie) {
    this.previous = '';
    this.lastPaint = -1;
    this.marks = [];
    this.lastMarks = [];
    hud.dataset.mode = run.mode;
    hud.innerHTML = `<div class="top-left"><span class="diamond">IV</span><div><small id="area"></small>
      <strong id="objective"></strong>
      <div id="pressure" hidden><i></i></div></div></div>
      <div class="top-right"><div id="right-score"></div>
        <button class="tool" data-act="pause" aria-label="Pause">${icon('pause')}</button></div>
      <div id="bearings"></div><div id="marks"></div>
      <div class="gauge"><small id="speed"></small><div><i></i></div><small id="height"></small></div>
      <div id="advice"></div><div id="call"></div><div id="commands"></div>
      <button class="skip" data-act="skip" ${run.mode === 'lesson' ? '' : 'hidden'}>Skip lesson ›</button>`;
    touch.innerHTML = `<div id="stick" data-control="stick"><i id="nub"></i></div>
      <div id="right-pad">${touchKey('brake', 'Brake')}${touchKey('dash', 'Surge')}</div>
      <div id="air-keys">${run.match ? touchKey('target', 'Focus') + touchKey('follow', 'Follow') +
        touchKey('pass', 'Pass') + touchKey('signal', 'Signal') + touchKey('power', 'Power') +
        touchKey('strike', 'Intercept') : ''}</div>`;
    if (run.match) {
      read('pressure').hidden = false;
      read('right-score').innerHTML = '<small id="egg"></small><strong id="timer"></strong>';
      read('bearings').innerHTML = '<i></i><span id="course"></span>';
    }
  }

  private markers(run: Sortie, camera: PerspectiveCamera) {
    const f = run.f;
    const phone = this.input.device === 'touch';
    const used: number[][] = [];
    let count = 0;
    for (const m of this.lastMarks) {
      const d = distance(f, m.point);
      if (d < 6.5 || (phone && m.color === 'pale' && !m.active && d > 400)) continue;
      marker.copy(m.point);
      marker.y += d < 85 ? 5 : 12;
      marker.applyMatrix4(camera.matrixWorldInverse);
      const behind = marker.z > -0.01;
      const dx = marker.x / camera.aspect;
      const dy = -marker.y;
      marker.applyMatrix4(camera.projectionMatrix);
      const mag = Math.max(Math.abs(marker.x), Math.abs(marker.y));
      const edge = behind || mag > 0.91;
      if (edge && !m.active) continue;
      let x = marker.x, y = -marker.y;
      const heading = Math.atan2(dy, dx);
      if (edge) {
        const scale = Math.max(Math.abs(dx) / 0.89, Math.abs(dy) / 0.58, 0.01);
        x = dx / scale;
        y = dy / scale;
        if (behind && Math.abs(x) < 0.5) { x = x > 0 ? 0.86 : -0.86; y = 0.18; }
      }
      let px = clamp((x + 1) * 0.5, 0.048, 0.952) * innerWidth;
      let py = clamp((y + 1) * 0.5, 0.14, 0.8) * innerHeight;
      if (phone && py > innerHeight * 0.62 && (px < 140 || px > innerWidth - 158)) py = innerHeight * 0.59;
      const wide = m.name && m.color !== 'red';
      if (wide) px = clamp(px, 64, innerWidth - 64);
      let crowded = false;
      for (const [a, b, w] of used) if (Math.abs(a - px) < w + (wide ? 41 : 5) && Math.abs(py - b) < 22) crowded = true;
      if (crowded && !m.active) continue;
      if (crowded) py += 27;
      used.push([px, py, wide ? 41 : 5]);
      if (!this.marks[count]) {
        const el = document.createElement('div');
        el.innerHTML = '<i></i><span></span>';
        this.marks.push(el);
        read('marks').append(el);
      }
      const el = this.marks[count++];
      el.hidden = false;
      const cls = 'mark ' + m.color + (m.active ? ' chosen' : '') + (edge ? ' edge' : '');
      if (el.className !== cls) el.className = cls;
      el.style.transform = 'translate3d(' + px.toFixed(1) + 'px,' + py.toFixed(1) + 'px,0)';
      el.firstElementChild!.setAttribute('style', edge ? 'transform:rotate(' + heading.toFixed(2) + 'rad)' : '');
      const text = m.name + (m.active ? '  ' + Math.round(d) + ' m' : '');
      if (el.lastElementChild!.textContent !== text) el.lastElementChild!.textContent = text;
    }
    for (let i = count; i < this.marks.length; i++) this.marks[i].hidden = true;
  }

  private match(m: Match) {
    const phone = this.input.device === 'touch';
    const k = keys[this.input.device];
    const focused = m.targeting;
    write('area', m.danger > 0.72 ? 'Flag in danger' : m.hot ? 'Under attack' : 'Fourth Wing');
    write('objective', m.holderName + (m.holder < 0 ? ' carry' : ' carries') + ' the flag');
    read('pressure').firstElementChild!.setAttribute('style', 'width:' + Math.round(m.danger * 100) + '%');
    read('pressure').classList.toggle('hot', m.hot);
    write('egg', m.egg >= 0 ? 'Egg in flight' : m.signal < 0 ? 'Find the egg' : 'Strike en route');
    write('timer', clock(m.seconds));
    write('course', (phone ? '' : k.target + '   ') + focused + '   ·   ' + (phone ? 'Follow' : 'Hold ' + k.follow));
    read('bearings').classList.toggle('tracking', this.input.pilot.follow);
    const call = m.callout;
    write('call', call);
    read('call').classList.toggle('alert', m.danger > 0.72 && !m.notice);
    const canPass = m.ready;
    const hint = m.mark !== -1 && m.signal === -1 && !m.intel.has(m.mark) ?
      k.signal + '   Relay ' + towers[m.mark].name :
      canPass ? k.pass + (m.holder < 0 ? '   Pass the flag' : '   Take the flag') :
        m.hot && !m.cooldown ? k.strike + '   Intercept' :
          m.signal === -1 && m.focus === -1 ? k.target + '   Change course' : '';
    const power = m.power ? m.power + 's' : skills[m.f.index][0];
    const strike = m.cooldown ? m.cooldown + 's' : 'Intercept';
    if (!phone) {
      const options = [[k.pass, 'Pass'], [k.signal, 'Signal'], [k.power, power], [k.strike, strike]];
      const id = options.flat().join(',');
      if (id !== this.previous) {
        this.previous = id;
        read('commands').innerHTML = options.map(([key, text]) => `<span><kbd>${key}</kbd> ${text}</span>`).join('');
      }
    }
    return hint;
  }

  paint(run: Sortie, camera: PerspectiveCamera, inverted: boolean) {
    const { f, goal, launching, mode } = run;
    const mobile = this.input.device === 'touch';
    const k = keys[this.input.device];
    hud.classList.toggle('cinematic', launching);
    touch.hidden = !mobile || launching;
    read('commands').hidden = mobile;
    if (this.lastPaint < 0 || run.time - this.lastPaint > 0.067) {
      this.lastPaint = run.time;
      let text = '';
      if (run.match) {
        text = this.match(run.match);
        this.lastMarks = run.match.markers();
      } else if (!launching) {
        const lesson = mode === 'lesson';
        const dive = inverted ? k.lift : k.dive;
        const lift = inverted ? k.dive : k.lift;
        write('area', lesson ? 'Flight lesson' : 'Basgiath');
        write('objective', lesson ? ['Bank', 'Dive', 'Climb', 'Surge'][goal] : 'Free flight');
        if (lesson) text = [k.turn + '   Bank into a turn', dive + '   Pitch down to dive',
          lift + '   Pull out and climb', k.surge + '   Surge'][goal] ?? '';
        else if (run.time < 9) text = mobile ? 'Drag the sky to look around' :
          this.input.device === 'pad' ? 'Right stick   Look around' : 'A / D  Bank    ·    W / S  Dive & climb    ·    Shift  Surge';
      }
      write('advice', f.warning ? 'Pull up' : f.edge ? 'Turning back into the valley' : text);
      read('advice').classList.toggle('warning', f.warning);
      write('speed', Math.round(f.speed) + ' m/s');
      write('height', Math.max(0, Math.round(f.clearance)) + ' m  clear');
      hud.querySelector<HTMLElement>('.gauge i')!.style.width = 100 * f.effort + '%';
    }
    if (this.lastMarks.length) this.markers(run, camera);
  }
}
