import { Vector3, type PerspectiveCamera } from 'three';

import { crest } from './emblem';
import type { Controls } from './controls';
import type { Coach } from './tutorial/coach';
import { Overlay } from './tutorial/overlay';
import { icon } from './glyphs';
import { holdTime, type Rescue } from './sim/rescue';
import { clamp } from './sim/course';
import { distance, towers } from './sim/land';
import { skills, type Match, type Marker } from './sim/match';
import { type Battle, locations } from './sim/battle';
import type { Border } from './sim/border';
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
function cooldown(control: string, seconds: number) {
  const button = touch.querySelector<HTMLButtonElement>('button[data-control="' + control + '"]');
  if (!button) return;
  const text = seconds + 's';
  if (!seconds) button.removeAttribute('data-rest');
  else if (button.dataset.rest !== text) button.dataset.rest = text;
}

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
  private projection?: { run: Sortie; camera: PerspectiveCamera };
  private instructor = new Overlay(hud, touch);
  private panel?: DOMRect;
  private header = 0;
  private corners: { x: number; y: number; side: number }[] = [];

  // Cache the actual pad bounds on layout changes, including safe areas and
  // different action rows. Avoid reading layout in the projection loop.
  private layout = new ResizeObserver(() => {
    const rect = (selector: string) => document.querySelector(selector)!.getBoundingClientRect();
    const stick = rect('#stick'), gauge = rect('.gauge'), air = rect('#air-keys'), dash = rect('#right-pad');
    this.header = Math.max(rect('.top-left').bottom, rect('.top-right').bottom, rect('#bearings').bottom);
    if (hud.classList.contains('guided') && this.projection?.run.border) {
      this.header = Math.max(this.header, rect('#call').bottom);
    }
    const panel = rect('#tutorial');
    this.panel = panel.height ? panel : undefined;
    this.corners = [];
    if (stick.width) this.corners.push({ x: Math.max(stick.right, gauge.right), y: gauge.height ? gauge.top : stick.top, side: 1 });
    if (air.height || dash.height) this.corners.push({
      x: Math.min(air.width ? air.left : innerWidth, dash.width ? dash.left : innerWidth),
      y: air.height ? air.top : dash.top, side: -1
    });
    if (!hud.hidden && this.projection) this.markers(this.projection.run, this.projection.camera);
  });

  constructor(private input: Controls) {}

  mount(run: Sortie) {
    this.previous = '';
    this.lastPaint = -1;
    this.marks = [];
    this.lastMarks = [];
    hud.classList.remove('discovery');
    hud.dataset.mode = run.mode;
    hud.dataset.phase = touch.dataset.phase = '';
    hud.innerHTML = `<div class="top-left"><span class="diamond">IV</span><div><small id="area"></small>
      <strong id="objective"></strong>
      <div id="pressure" hidden><i></i></div></div></div>
      <div class="top-right"><div id="right-score"></div>
        <button class="tool" data-act="pause" aria-label="Pause">${icon('pause')}</button></div>
      <div id="bearings"></div><div id="marks"></div>
      <div class="gauge"><small id="speed"></small><div><i></i></div><small id="height"></small></div>
      <div id="advice"></div><div id="call"></div><div id="commands"></div>
      <div id="sight" hidden><div></div><i></i></div>
      <button class="skip" data-act="skip" ${run.mode === 'lesson' ? '' : 'hidden'}>Skip lesson ›</button>`;
    touch.innerHTML = `<div id="stick" data-control="stick"><i id="nub">${crest()}</i></div>
      <div id="right-pad">${touchKey('brake', 'Brake')}${touchKey('dash', 'Surge')}</div>
      <div id="air-keys">${run.battle ? touchKey('target', 'Focus') + touchKey('follow', 'Follow') +
        touchKey('pass', 'Draw') + touchKey('signal', 'Blade') + touchKey('power', 'Bolt') + touchKey('strike', 'Fire') :
        run.match?.practice ? touchKey('follow', 'Follow') + touchKey('pass', 'Pass') :
        run.match ? touchKey('target', 'Focus') + touchKey('follow', 'Follow') +
        touchKey('pass', 'Pass') + touchKey('signal', 'Signal') + touchKey('power', 'Power') +
        touchKey('strike', 'Intercept') : run.border ? touchKey('follow', 'Follow') +
        (run.mode === 'night' ? touchKey('signal', 'Call') : '') : run.landing ? touchKey('land', 'Land') : ''}</div>`;
    this.instructor.mount();
    this.projection = undefined;
    this.layout.disconnect();
    for (const el of document.querySelectorAll('#hud, .top-left, .top-right, #bearings, .gauge, #stick, #air-keys, #right-pad, #tutorial, #call')) {
      this.layout.observe(el);
    }
    if (run.match || run.border || run.battle || run.dive) {
      read('pressure').hidden = !(run.match || run.battle);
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
      marker.y += m.name === 'Liam' ? 0.93 : d < 85 ? 5 : 12;
      marker.applyMatrix4(camera.matrixWorldInverse);
      const behind = marker.z > -0.01;
      const dx = marker.x / camera.aspect;
      const dy = -marker.y;
      marker.applyMatrix4(camera.projectionMatrix);
      const mag = Math.max(Math.abs(marker.x), Math.abs(marker.y));
      let edge = behind || mag > 0.91;
      if (edge && !m.active) continue;
      let x = marker.x, y = -marker.y;
      let heading = Math.atan2(dy, dx);
      if (edge) {
        const scale = Math.max(Math.abs(dx) / 0.89, Math.abs(dy) / 0.58, 0.01);
        x = dx / scale;
        y = dy / scale;
        if (behind && Math.abs(x) < 0.5) { x = x > 0 ? 0.86 : -0.86; y = 0.18; }
      }
      let px = clamp((x + 1) * 0.5, 0.048, 0.952) * innerWidth;
      let py = clamp((y + 1) * 0.5, 0.14, 0.8) * innerHeight;
      const wide = m.name && (m.color !== 'red' || m.active);
      const half = wide ? m.active ? 61 : 42 : 6;
      px = clamp(px, half + 5, innerWidth - half - 5);
      const top = this.header + (wide ? 26 : 11);
      let bottom = innerHeight * (phone ? 0.73 : 0.8);
      py = Math.max(py, top);
      if (phone) {
        for (const pad of this.corners) {
          const limit = pad.x + pad.side * (half + 8);
          const side = pad.side * (limit - px);
          const above = pad.y - 14;
          if (side <= 0) continue;
          if (py - above > side || above < top) px = limit;
          else bottom = Math.min(bottom, above);
        }
      }
      const panel = this.panel;
      if (panel && px + half > panel.left && px - half < panel.right) bottom = Math.min(bottom, panel.top - 12);
      py = Math.max(top, Math.min(py, bottom));
      const occupied = (y: number) => used.some(([a, b, w]) => Math.abs(a - px) < w + half && Math.abs(y - b) < 23);
      if (occupied(py)) {
        if (!m.active) continue;
        if (py + 26 <= bottom && !occupied(py + 26)) py += 26;
        else if (py - 26 >= top && !occupied(py - 26)) py -= 26;
        else px = clamp(px + (px > innerWidth / 2 ? -1 : 1) * 127, half, innerWidth - half);
      }
      if (phone && !edge && m.active) {
        const offX = (x + 1) * 0.5 * innerWidth - px;
        const offY = (y + 1) * 0.5 * innerHeight - py;
        if (Math.hypot(offX, offY) > 19) {
          edge = true;
          heading = Math.atan2(offY, offX);
        }
      }
      used.push([px, py, half]);
      if (!this.marks[count]) {
        const el = document.createElement('div');
        el.innerHTML = '<i></i><span></span>';
        this.marks.push(el);
        read('marks').append(el);
      }
      const el = this.marks[count++];
      el.hidden = false;
      const turn = m.name === '↶';
      const cls = 'mark ' + m.color + (m.active ? ' chosen' : '') + (edge ? ' edge' : '') +
        (turn ? ' turning' : '') + (run.match?.carrier === m.point ? ' carrier' : '');
      if (el.className !== cls) el.className = cls;
      el.style.transform = 'translate3d(' + px.toFixed(1) + 'px,' + py.toFixed(1) + 'px,0)';
      el.firstElementChild!.setAttribute('style', edge ? 'transform:rotate(' + heading.toFixed(2) + 'rad)' : '');
      const text = m.name + (m.active ? '  ' + Math.round(d) + ' m' : '');
      if (el.lastElementChild!.textContent !== text) el.lastElementChild!.textContent = text;
    }
    for (let i = count; i < this.marks.length; i++) this.marks[i].hidden = true;
  }

  private drill(run: Sortie, inverted: boolean) {
    const k = keys[this.input.device];
    write('area', 'Flight practice');
    const m = run.match;
    if (m) {
      read('pressure').hidden = true;
      write('objective', m.holder < 0 ? 'You carry the flag' : m.holderName + ' carries');
      write('egg', 'Handoffs · ' + Math.max(0, Math.ceil(35 - m.time)) + 's');
      write('timer', m.passes + ' / 2');
      write('course', 'Formation   ·   Hold ' + k.follow);
      read('bearings').classList.toggle('tracking', this.input.pilot.follow);
      write('call', m.notice?.text ?? 'Match their altitude and heading within 59 m.');
      this.lastMarks = m.markers();
      return m.passes === 2 ? '' : m.ready ? k.pass + (m.holder < 0 ? '   Pass the flag' : '   Take the flag') :
        'Hold ' + k.follow + '   Join formation';
    }
    const d = run.dive!;
    write('objective', d.pulling ? 'Recover' : 'Power dive');
    write('egg', 'Above training floor');
    write('timer', d.room + ' m');
    write('course', d.pulling ? 'Pull up' : 'Drop   ·   ' + d.needed + ' m');
    write('call', d.pulling ? 'Climb now. Hold the nose up.' : 'Dive 72 m. Reach 37 m/s before you pull up.');
    const up = inverted ? k.dive : k.lift, down = inverted ? k.lift : k.dive;
    return d.pulling ? up + '   Pull up' : down + '   Dive';
  }

  private landing(run: Sortie, inverted: boolean) {
    const l = run.landing!;
    const pad = this.input.device === 'pad';
    const phone = this.input.device === 'touch';
    const action = l.action;
    const label = (phone ? '' : pad ? 'L3   ' : 'L   ') + action;
    const land = touch.querySelector<HTMLButtonElement>('[data-control="land"]')!;
    land.hidden = !action;
    land.textContent = action;
    read('right-pad').hidden = l.active && l.phase !== 'approach';
    hud.dataset.phase = l.phase;
    write('area', 'Basgiath');
    write('objective', l.active ? l.phase === 'grounded' ? 'Summit' : l.phase.replace('-', ' ') : 'Free flight');
    this.lastMarks = l.phase === 'approach' ? [{ point: l.focus, name: 'Approach', color: 'gold', active: true }] : [];
    write('call', l.active ? l.hint : '');
    if (l.phase === 'approach' && !l.committed) return (phone ? 'Brake' : pad ? 'LT' : 'B') + '   Hold to land';
    if (l.active) return action ? label : '';
    if (run.time < 5.3) return phone ? 'Drag the sky to look around' : pad ? 'Right stick   Look around' :
      `A / D  Bank    ·    ${inverted ? 'S / W' : 'W / S'}  Dive & climb    ·    Shift  Surge`;
    if (run.time < 11 || !l.ready && run.time < 16) return l.ready ? label + ' on the summit' : l.hint;
    return '';
  }

  private defense(b: Battle, inverted: boolean) {
    const phone = this.input.device === 'touch', k = keys[this.input.device];
    const [lure, signal, bolt, hit] = phone ? ['Draw', 'Blade', 'Bolt', 'Strike'] : [k.pass, k.signal, k.power, k.strike];
    const phase = b.stopped ? 'aim' : b.witness || b.mourning || b.crossing ? 'watch' : '';
    if (hud.dataset.phase !== phase) {
      hud.dataset.phase = touch.dataset.phase = phase;
      touch.querySelector('[data-control="strike"]')!.textContent = b.stopped ? 'Strike' : 'Fire';
    }
    const pace = Math.floor(b.progress.reduce((sum, v) => sum + (v < 0 ? 0 : v), 0) * 100 / (3 - b.deaths));
    write('area', b.stopped ? 'Time stopped' : 'Resson  ·  ' + b.alive + ' venin');
    write('objective', b.stopped ? 'Guide the bolt' : b.heat > 0.53 ? 'Break pursuit' : b.alive ? 'Protect the road' : 'Cover the mine');
    write('egg', b.stopped ? 'Hold' : 'Through the gate');
    write('timer', b.stopped ? b.frozen.toFixed(1) + ' s' : b.saved + ' / 3');
    const risk = Math.max(b.threat, b.heat);
    read('pressure').hidden = !!phase || !b.alive;
    read('pressure').classList.toggle('hot', risk > 0.59);
    read('pressure').firstElementChild!.setAttribute('style', 'width:' + 100 * risk + '%');
    write('call', b.callout);
    read('call').classList.toggle('alert', !phase && risk > 0.67);
    const follow = (phone ? '' : k.target + '  ') + (locations[b.selected] ?? 'Mine') +
      '   ·   ' + (phone ? 'Follow' : 'Hold ' + k.follow);
    write('course', phase ? '' : b.alive ? follow : 'Evacuation   ·   ' + pace + '%');
    read('bearings').classList.toggle('tracking', b.stopped ? b.centered : b.locked);
    read('sight').hidden = !b.stopped;
    if (phone) {
      cooldown('pass', phase ? 0 : b.lure);
      cooldown('strike', phase ? 0 : b.cooldown);
      cooldown('power', phase || b.alive === 1 ? 0 : b.charge);
    }
    if (b.stopped) {
      read('sight').style.setProperty('--charge', b.centered ? '360deg' : '235deg');
      read('sight').style.setProperty('--drift', '0px');
      if (b.centered) return phone ? 'Tap Strike' : hit + '   Release the bolt';
      const offset = b.arc;
      const horizontal = Math.abs(offset.x) >= Math.abs(offset.y);
      const course = horizontal ? offset.x < 0 ? 'right' : 'left' : offset.y < 0 ? 'down' : 'up';
      const key = horizontal ? offset.x < 0 ? 'D' : 'A' : (offset.y < 0) !== inverted ? 'W' : 'S';
      return (this.input.device === 'keys' ? key : 'Stick') + '   Guide the fork ' + course;
    }
    if (phase) return '';
    if (!phone) {
      const power = b.charge ? b.charge + 's' : b.alive === 2 ? 'Andarna' : 'Lightning';
      const options = [[k.pass, b.lure ? b.lure + 's' : 'Draw off'], [k.signal, b.alive === 1 ? 'Xaden' : 'Blade'],
        [k.power, b.alive === 1 ? 'Spent' : power], [k.strike, b.cooldown ? b.cooldown + 's' : 'Fire']];
      const id = options.flat().join(',');
      if (id !== this.previous) {
        this.previous = id;
        read('commands').innerHTML = b.alive ? options.map(([key, text]) => `<span><kbd>${key}</kbd> ${text}</span>`).join('') : '';
      }
    }
    if (!b.alive) return 'Fly low to hasten the crossing';
    if (b.ambush) return !b.lure && !b.called ? lure + '   Draw off wyverns' : '';
    if (b.canCast) return bolt + (b.alive === 2 ? '   Call Andarna' : '   Strike the venin');
    if (b.canBlade && (b.lightning < 0 || b.lightning > 0.52)) return signal + (b.alive === 1 ? '   Signal Xaden' : '   Signal a flier');
    if (!b.lure && b.time > 4 && !b.called) return lure + '   Draw off wyverns';
    if (b.called && b.heat > 0.3) return phone ? 'Use Fire to escape' : k.strike + '   Scatter pursuers';
    return this.input.pilot.follow ? '' : 'Hold ' + k.follow + '   Face the roof';
  }

  private border(b: Border) {
    const phone = this.input.device === 'touch';
    const k = keys[this.input.device];
    const eltuval = b.order === 'eltuval';
    const ahead = Math.round(distance(b.f, b.target));
    write('area', eltuval ? 'New orders' : b.broken ? 'Beyond the wards' : 'Southeast sector');
    write('objective', b.label);
    write('egg', eltuval ? 'Report by' : b.waiting ? '' : 'Distance');
    write('timer', eltuval ? clock(b.timeLeft) : b.waiting ? '' : ahead + ' m');
    const course = eltuval ? 'Eltuval' : 'Athebyne';
    write('course', b.waiting ? '' : course + '   ·   ' + (phone ? 'Follow' : 'Hold ' + k.follow));
    read('bearings').classList.toggle('tracking', this.input.pilot.follow);
    write('call', b.callout);
    read('call').style.opacity = b.phase === 'wards' && b.f.z < 325 ? String(clamp((b.f.z - 225) / 93, 0.23, 1)) : '1';
    hud.classList.toggle('discovery', b.waiting);
    if (b.canCall) return phone ? 'Tap Call to hail ' + (b.phase === 'lake' ? 'the fliers' : 'the garrison') :
      k.signal + (b.phase === 'lake' ? '   Hail the gryphon fliers' : '   Call the garrison');
    if (b.waiting || b.phase === 'lake' && b.answer) return '';
    if (!this.input.pilot.follow) return 'Hold ' + k.follow + '   Follow the route';
    return eltuval && b.time < 8 ? k.surge + '   Surge through the pass' : '';
  }

  private incident(r: Rescue, inverted: boolean) {
    const k = keys[this.input.device], phone = this.input.device === 'touch';
    const [stop, take, strike] = phone ? ['Stop', 'Catch', 'Strike'] : [k.power, k.pass, k.strike];
    const dive = inverted ? k.lift : k.dive;
    let line = '', hint = '', title = '', score = '', timer = '';
    const phase = r.phase;
    switch (phase) {
      case 'approach':
        line = 'Deigh’s in trouble. Jack is closing on Liam!';
        hint = 'Hold ' + k.follow + '   Reach the fight';
        title = 'Fly to Liam';
        timer = clock(32 - r.age);
        break;
      case 'attack':
        line = r.age < 2.7 ? 'Violet   “He’s going to jump!”' : 'Andarna   “Call me when he falls.”';
        title = 'An attack in the air';
        break;
      case 'fall':
        line = 'Liam is falling!';
        hint = phone ? 'Tap Stop to freeze time' : stop + '   Stop time';
        title = 'Call Andarna';
        timer = (4 - r.age).toFixed(1) + ' s';
        break;
      case 'still':
        line = r.close ? 'Now! He’s just above you.' :
          r.warning ? 'Too far. Get underneath him.' : 'Andarna   “I can’t hold it much longer.”';
        hint = r.close ? phone ? 'Tap Catch' : take + '   Catch Liam' :
          phone ? (inverted ? 'Pull back' : 'Push up') + ' to dive beneath him' : dive + '   Dive beneath Liam';
        title = r.close ? 'Catch Liam' : 'Dive below him';
        score = 'Time stopped';
        timer = Math.max(0, holdTime - r.age).toFixed(1) + ' s';
        break;
      case 'catch':
        line = 'Tairn   “I have him.”';
        title = 'Liam is safe';
        break;
      case 'channel':
        title = 'Channel lightning';
        score = 'First strike';
        timer = Math.round(r.charge * 100) + '%';
        line = r.warning ? 'It’s slipping away. Hold the spire in sight.' :
          r.ready ? 'Release the charge!' : 'Violet   “It’s in my hands. I can’t hold it.”';
        hint = r.ready ? phone ? 'Tap Strike' : strike + '   Strike the spire' : 'Hold ' + k.follow + '   Face the signal spire';
        break;
      case 'strike':
        title = 'The signal spire';
        line = r.age < 2.57 ? '' : 'Violet   “Jack was still up there.”';
        break;
    }
    write('egg', score);
    write('timer', timer);
    write('call', line);
    write('course', title);
    read('bearings').classList.toggle('tracking', r.close || r.ready);
    read('call').classList.toggle('alert', r.warning);
    read('sight').hidden = phase !== 'channel';
    if (phase === 'channel') {
      const drift = Math.sin(r.age * 6) * (1 - r.charge) * 2.2;
      read('sight').style.setProperty('--charge', String(r.charge * 360) + 'deg');
      read('sight').style.setProperty('--drift', drift + 'vw');
    }
    if (r.drill) {
      write('area', 'Practice');
      write('objective', 'Rescue');
      read('pressure').hidden = true;
    }
    return hint;
  }

  private match(m: Match, inverted: boolean, coach: Coach) {
    const phone = this.input.device === 'touch';
    const k = keys[this.input.device];
    const focused = m.targeting;
    write('area', m.danger > 0.72 ? 'Flag in danger' : m.hot ? 'Under attack' : 'Fourth Wing');
    const carrier = innerWidth < 960 ? 'Flag · ' + m.holderName : m.holderName + ' carries the flag';
    write('objective', m.holder < 0 ? 'You carry the flag' : carrier);
    read('pressure').firstElementChild!.setAttribute('style', 'width:' + Math.round(m.danger * 100) + '%');
    read('pressure').classList.toggle('hot', m.hot);
    const phase = m.rescue && !m.rescue.safe ? m.rescue.phase : '';
    if (hud.dataset.phase !== phase) {
      hud.dataset.phase = touch.dataset.phase = phase;
      read('sight').hidden = true;
      for (const [key, usual, rescue] of [['power', 'Power', 'Stop'], ['pass', 'Pass', 'Catch'], ['strike', 'Intercept', 'Strike']]) {
        const el = touch.querySelector('[data-control="' + key + '"]');
        if (el) el.textContent = phase && phase !== 'approach' ? rescue : usual;
      }
    }
    if (phone) {
      cooldown('strike', phase ? 0 : m.cooldown);
      cooldown('power', phase ? 0 : m.power);
    }
    if (phase) return this.incident(m.rescue!, inverted);
    if (coach.course === 'defense') {
      write('egg', 'Flag defense');
      write('timer', (Number(m.drew) + Number(m.counters > 0)) + ' / 2');
    } else if (coach.course?.startsWith('bond-')) {
      write('egg', 'Rider power');
      write('timer', skills[m.f.index][0]);
    } else {
      write('egg', m.egg >= 0 ? 'Egg in flight' : m.signal < 0 ? 'Find the egg' : 'Strike en route');
      write('timer', clock(m.seconds));
    }
    write('course', coach.current ? focused :
      (phone ? '' : k.target + '   ') + focused + '   ·   ' + (phone ? 'Follow' : 'Hold ' + k.follow));
    read('bearings').classList.toggle('tracking', this.input.pilot.follow);
    const call = m.callout;
    write('call', call);
    read('call').classList.toggle('alert', m.danger > 0.72 && !m.notice);
    const canPass = m.ready;
    const looking = m.mark !== -1 && m.signal === -1 && !m.intel.has(m.mark);
    // The nose still points at the old watch for a moment after Focus.
    // Only ask for a course change while that watch remains selected.
    const hint = looking && m.clue ?
      k.signal + '   Relay ' + towers[m.mark].name :
      looking && m.focus === m.mark ? m.feints[m.mark] ? k.target + '   Change watch' : 'Draw closer. Watch the guards.' :
      canPass ? k.pass + (m.holder < 0 ? '   Pass the flag' : '   Take the flag') :
        m.retrieval ? k.power + '   Retrieve the flag' :
        m.hot && !m.cooldown ? phone ? 'Intercept the pursuit' : k.strike + '   Intercept' :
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

  paint(run: Sortie, camera: PerspectiveCamera, inverted: boolean, coach: Coach) {
    const { f, goal, launching, mode } = run;
    const mobile = this.input.device === 'touch';
    const k = keys[this.input.device];
    hud.classList.toggle('cinematic', launching);
    touch.hidden = !mobile || launching || !!run.border?.waiting;
    read('commands').hidden = mobile;
    if (this.instructor.changed(coach, this.input.device) || this.lastPaint < 0 || run.time - this.lastPaint > 0.067) {
      this.lastPaint = run.time;
      let text = '';
      if (run.landing) {
        text = this.landing(run, inverted);
      } else if (run.dive || run.match?.practice) {
        text = this.drill(run, inverted);
      } else if (run.battle) {
        text = this.defense(run.battle, inverted);
        this.lastMarks = run.battle.markers();
      } else if (run.border) {
        text = this.border(run.border);
        this.lastMarks = run.border.markers();
      } else if (run.match) {
        text = this.match(run.match, inverted, coach);
        this.lastMarks = run.match.markers();
        if (coach.course === 'defense' || coach.course?.startsWith('bond-')) {
          this.lastMarks = this.lastMarks.filter(mark => mark.color !== 'pale');
        }
      } else if (!launching) {
        const lesson = mode === 'lesson';
        const dive = inverted ? k.lift : k.dive;
        const lift = inverted ? k.dive : k.lift;
        write('area', lesson ? 'Flight lesson' : 'Basgiath');
        write('objective', lesson ? ['Bank', 'Dive', 'Climb', 'Surge', 'Flight control'][goal] : 'Free flight');
        if (lesson) text = [k.turn + '   Bank into a turn', dive + '   Pitch down to dive',
          lift + '   Pull out and climb', mobile ? 'Hold Surge to accelerate' : k.surge + '   Surge'][goal] ?? '';
        else if (run.time < 9) text = mobile ? 'Drag the sky to look around' :
          this.input.device === 'pad' ? 'Right stick   Look around' : `A / D  Bank    ·    ${inverted ? 'S / W' : 'W / S'}  Dive & climb    ·    Shift  Surge`;
      }
      write('advice', f.warning && (!run.battle || run.battle.airborne) ? 'Pull up' : f.edge ? 'Turning back into the valley' : text);
      read('advice').classList.toggle('warning', f.warning);
      read('height').classList.toggle('warning', f.warning);
      write('speed', Math.round(f.speed) + ' m/s');
      write('height', Math.max(0, Math.round(f.clearance)) + ' m  clear');
      hud.querySelector<HTMLElement>('.gauge i')!.style.width = 100 * f.effort + '%';
    }
    this.instructor.paint(coach, this.input.device, inverted);
    if (this.marks.length || this.lastMarks.length) {
      this.projection ??= { run, camera };
      this.markers(run, camera);
    }
  }
}
