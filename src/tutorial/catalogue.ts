import './catalogue.css';

import { bladeArt, icon } from '../glyphs';
import { presets } from '../rider/pose';
import { skills } from '../sim/match';
import { bondCourse, type Course } from './courses';

const flights = [
  ['Flight skills', [
    ['basics', 'First flight'],
    ['dive', 'Dive and recover'],
    ['landing', 'Land and take off']
  ]],
  ['First exercise', [
    ['formation', 'Take and pass the flag'],
    ['defense', 'Lure and intercept'],
    ['watch', 'Find the crystal egg'],
    ['rescue', 'Rescue and lightning']
  ]],
  ['Deployment', [
    ['night', 'Night orders and calls'],
    ['report', 'Race to headquarters'],
    ['battle', 'Defend Resson']
  ]]
] as const;

const sequence = flights.flatMap(([, rows]) => rows.map(([id, name]) => ({ id, name })));
const powers = presets.map((_, i) => ({ id: bondCourse(i), name: skills[i][0] }));

export function nextLesson(id: Course, learned: Course[]) {
  const path = id.startsWith('bond-') ? powers : sequence;
  return path.slice(path.findIndex(item => item.id === id) + 1).find(item => !learned.includes(item.id));
}

export function catalogue(enabled: boolean, learned: Course[], bonds = false): string {
  const lesson = (id: Course, name: string, power?: string) => {
    const done = learned.includes(id);
    const label = [name, power, done && 'Completed'].filter(Boolean).join(', ');
    return `<button data-act="learn-${id}" aria-label="${label}">
      <span class="lesson-mark" aria-hidden="true">${done ? icon('check') : ''}</span>
      <span>${name}${power ? `<small>${power}</small>` : ''}</span></button>`;
  };
  const heading = bonds ? 'Rider powers' : 'Tutorials';
  const summary = bonds ? 'Choose a rider to try their power in flight.' :
    'Lessons pause for your input. Your story checkpoint stays intact.';
  const list = bonds ? presets.map(({ name }, i) => lesson(bondCourse(i), name, skills[i][0])).join('') :
    flights.map(([group, rows]) => `<section><h3>${group}</h3>
      ${rows.map(([id, name]) => lesson(id, name)).join('')}</section>`).join('');
  const complete = powers.every(item => learned.includes(item.id));
  return `<section class="catalogue" aria-labelledby="catalogue-title">
    <h2 id="catalogue-title">${bladeArt}${heading}${bladeArt}</h2>
    <p>${summary}</p>
    <nav class="lessons${bonds ? ' bond-lessons' : ''}" aria-label="${heading}">${list}</nav>
    <footer>
      <button data-act="${bonds ? 'close-bonds' : 'close-tutorials'}">${icon('back')} Back</button>
      ${bonds ? '' : `<button data-act="choose-power">${complete ? icon('check') : ''}Rider powers ${icon('back')}</button>
      <button data-act="toggle-tutorials" aria-pressed="${enabled}">In-flight tutorials <strong>${enabled ? 'On' : 'Off'}</strong></button>`}
    </footer>
  </section>`;
}
