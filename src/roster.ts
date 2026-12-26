import './roster.css';

import { bondFor, bondLabel } from './drake/bonds';
import { crestRule, icon, wingArrow } from './glyphs';
import { presets } from './rider';
import type { Exhibit } from './scene/inspect';
import { skills } from './sim/match';

const art = import.meta.glob<string>('./rider/portraits/*.webp', { eager: true, query: '?url', import: 'default' });
const portrait = (i: number, small = false) => {
  const name = presets[i].name.split(' ')[0].toLowerCase();
  return art[`./rider/portraits/${name}${small ? '-small' : ''}.webp`];
};

export function roster(index: number, exhibit: Exhibit, close: boolean) {
  const pair = bondFor(index);
  const [power, description] = skills[index];
  const list = presets.map((p, i) => `<button class="sitter aux" data-act="rider-${i}"
    aria-label="${p.name}" aria-pressed="${i === index}"><img src="${portrait(i, true)}" alt=""></button>`).join('');
  const choice = (view: Exhibit, title: string) => `<button data-act="view-${view}" aria-pressed="${exhibit === view}">${title}</button>`;
  const full = exhibit === 'portrait';
  return `${full ? `<img class="painting" src="${portrait(index)}" alt="Portrait of ${presets[index].name}">` : ''}
    <section class="book">
      <small>Riders Quadrant</small>
      <h2>Choose rider</h2>${crestRule}
      <div class="faces">${list}</div>
      <div class="leaf"><button class="aux" aria-label="Previous rider" data-act="prev-rider">${icon('back')}</button>
        <div><small>${String(index + 1).padStart(2, '0')} / 11</small>
          <h3>${presets[index].name}</h3><div class="bond">${bondLabel(index)}</div></div>
        <button class="aux" aria-label="Next rider" data-act="next-rider">${icon('back')}</button></div>
      <p><strong>${power}</strong> &nbsp; ${description}</p>
      <button class="primary" data-act="select">${wingArrow}<span>Select rider</span></button>
    </section>
    <div class="study">
      <div class="lenses">${choice('portrait', 'Portrait')}${choice('rider', 'Rider')}
        ${choice('dragon', pair[0].name)}${pair[1] ? choice('companion', pair[1].name) : ''}</div>
      <div class="study-hint" aria-live="polite">
        <span id="turn-hint">${full ? '' : 'Drag to turn'}</span>
        ${full ? '' : `<button data-act="zoom">${icon('eye')} ${close ? 'Full view' : 'Zoom in'}</button>`}
      </div>
    </div>
    <button class="to-field" data-act="practice">${icon('back')} Back</button>`;
}
