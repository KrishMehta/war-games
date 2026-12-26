import './options.css';

import type { Controls } from './controls';
import { crestRule, icon } from './glyphs';
import type { Settings } from './progress';
import notices from '../notices/Gauntlet-credits.txt?url';
import license from '../notices/Gauntlet-MIT.txt?url';

export type Slider = 'master' | 'music' | 'effects' | 'wind' | 'sensitivity';
export type Switch = 'tutorials' | 'invert' | 'muted' | 'reduced' | 'quality';

export function readout(s: Settings, name: Switch) {
  if (name === 'quality') return { high: 'High', low: 'Low', auto: 'Auto' }[s.quality];
  return s[name] ? 'On' : 'Off';
}

const back = (act: string) => `<button data-act="${act}" class="go-back">${icon('back')} Back</button>`;
const note = (memory: boolean) => memory ?
  'Storage unavailable. Changes last until you reload.' : 'Saved on this device.';

export function options(s: Settings, memory: boolean) {
  const toggle = (name: Switch, label: string) => `<button data-act="opt-${name}" class="option">
    ${label}<strong>${readout(s, name)}</strong></button>`;
  const volume = (name: Slider, label: string) => {
    const v = Math.round(100 * s[name]);
    const scale = name === 'sensitivity';
    return `<label class="option"><span>${label}</span>
      <input aria-label="${label}" type="range" min="${scale ? 35 : 0}" max="${scale ? 200 : 100}" step="1"
        value="${v}" data-pref="${name}"><output>${v}%</output></label>`;
  };
  return `<section class="ledger">
    <h2>Settings</h2>${crestRule}
    <div class="spread">
      <section><small>Flight</small>${volume('sensitivity', 'Sensitivity')}
        ${toggle('invert', 'Invert Y')}${toggle('reduced', 'Reduced motion')}${toggle('quality', 'Graphics')}
        ${toggle('tutorials', 'In-flight tutorials')}
        <button data-act="controls" class="option">Flight controls ${icon('aim')}</button>
      </section>
      <section><small>Sound</small>${volume('master', 'Master')}${volume('music', 'Music')}
        ${volume('effects', 'Effects')}${volume('wind', 'Wind')}${toggle('muted', 'Mute')}</section>
    </div>
    <footer>${back('close-options')}<span id="save-note">${note(memory)}</span>
      <button data-act="credits">Credits</button></footer>
  </section>`;
}

type Device = Controls['device'];
const keys = {
  keys: ['A / D', 'W / S', 'Shift / B', 'Right drag', 'C', 'G', 'F', 'L', 'E', 'Q', 'Space', 'T', 'Esc', 'R'],
  pad: ['Left stick', 'Left stick', 'RT / LT', 'Right stick', 'R3', 'D-pad ↓', 'LB', 'L3', 'X', 'Y', 'A', 'RB', 'Start', 'Select'],
  touch: ['Stick', 'Stick', 'Surge / Brake', 'Drag the sky', 'Release', 'Follow', 'Focus', 'Land', 'Pass', 'Signal', 'Intercept', 'Power', 'Ⅱ', 'Pause menu']
};
const tasks = ['Bank', 'Dive / climb', 'Surge / brake', 'Free look', 'Recenter', 'Follow course · hold',
  'Next target', 'Land / take off', 'Take / pass / catch', 'Relay / hail', 'Intercept / strike', 'Ability / stop time', 'Pause', 'Retry'];

export function commands(device: Device, inverted: boolean) {
  const pitch = device === 'keys' ? inverted ? 'S / W' : 'W / S' : inverted ? 'Stick ↓ / ↑' : 'Stick ↑ / ↓';
  const skip = device === 'keys' ? 'H' : device === 'pad' ? 'D-pad →' : 'Skip tip';
  const tab = (d: Device, title: string) => `<button data-act="device-${d}" aria-pressed="${device === d}">${title}</button>`;
  const group = (i: number) => tasks.slice(i, i + 7).map((task, j) =>
    `<div class="mapping"><span>${task}</span><strong>${i + j === 1 ? pitch : keys[device][i + j]}</strong></div>`).join('');
  const battle = device === 'touch' ? 'Draw, Blade, Fire and Bolt' : device === 'pad' ? 'X, Y, A and RB' : 'E, Q, Space and T';
  return `<section class="ledger manual">
    <h2>Flight controls</h2>
    <nav>${tab('keys', 'Keyboard & mouse')}${tab('pad', 'Controller')}${tab('touch', 'Touch')}</nav>
    <div class="spread"><section>${group(0)}</section><section>${group(7)}</section></div>
    <p>${device === 'keys' ? 'You can also steer by dragging with the left mouse button. ' : ''}
      In Resson, use ${battle} to draw off wyverns, call a blade, breathe fire and channel lightning, respectively.</p>
    <footer>${back('close-controls')}<span>Skip a tutorial hint with ${skip}.</span></footer>
  </section>`;
}

export function credits() {
  return `<section class="page credits">
    <small>War Games</small><h2>Credits</h2>${crestRule}
    <p>An unofficial fan game by Krish Mehta, inspired by <em>Fourth Wing</em> by Rebecca Yarros. No affiliation with the author or publisher.</p>
    <p>Returning riders, dragons, portraits and summit from <em>The Gauntlet</em>. Alpine terrain adapted from swissALTI3D, ©swisstopo.</p>
    <p>Original score and effects created with OpenAI Sound. Built with Three.js, Cinzel and Crimson Pro.</p>
    <p><a href="${notices}" target="_blank" rel="noopener">Materials, sound and software credits</a><br>
      <a href="${license}" target="_blank" rel="noopener">The Gauntlet code licence</a></p>
    ${back('close-credits')}
  </section>`;
}
