import './overlay.css';
import type { Controls } from '../controls';
import type { Coach } from './coach';
import type { Control, Prompt } from './prompt';

type Device = Controls['device'];
const keys = { follow: 'G', dash: 'Shift', brake: 'B', pass: 'E', power: 'T', land: 'L', signal: 'Q',
  target: 'F', strike: 'Space', turn: 'A / D', left: 'A', right: 'D', dive: 'W', lift: 'S',
  look: 'Right drag', center: 'C', none: '' };
const pad = { follow: 'D-pad ↓', dash: 'RT', brake: 'LT', pass: 'X', power: 'RB', land: 'L3', signal: 'Y',
  target: 'LB', strike: 'A', turn: 'Stick ↔', left: 'Stick ←', right: 'Stick →', dive: 'Stick ↑',
  lift: 'Stick ↓', look: 'Right stick', center: 'R3', none: '' };
const steering: Control[] = ['turn', 'left', 'right', 'dive', 'lift'];
const hold: Control[] = ['follow', 'dash', 'brake', ...steering];

export function controlLabel(control: Control, device: Device, inverted: boolean, button?: string) {
  const key = inverted && control === 'lift' ? 'dive' : inverted && control === 'dive' ? 'lift' : control;
  if (key === 'none') return ['', ''];
  if (key === 'look') return ['', device === 'touch' ? 'Drag sky' : device === 'keys' ? keys.look : pad.look];
  const name = device === 'keys' ? keys[key] : device === 'pad' ? pad[key] :
    steering.includes(key) ? pad[key] : button ?? '';
  return [hold.includes(key) ? 'Hold' : device === 'touch' ? 'Tap' : 'Press', name];
}

export class Overlay {
  readonly panel = document.createElement('aside');
  private signature = '';
  private active?: HTMLElement;
  private last?: Prompt;
  private lastDevice?: Device;

  constructor(private hud: HTMLElement, private touch: HTMLElement) {
    this.panel.id = 'tutorial';
    this.panel.hidden = true;
    this.panel.innerHTML = `<div class="lesson-bar">
      <small>Tutorial <span class="lesson-clock">Time paused</span></small>
      <button data-act="skip-tip" aria-label="Skip tip"><span></span>Skip tip</button>
      </div><div role="status" aria-live="polite" aria-atomic="true">
      <div class="lesson-heading"><span></span><kbd></kbd><strong></strong></div>
      <p></p></div>`;
  }

  mount() {
    this.last = undefined;
    this.lastDevice = undefined;
    this.hide();
    this.hud.append(this.panel);
  }

  changed(coach: Coach, device: Device) {
    const different = this.last?.id !== coach.current?.id || this.last?.control !== coach.current?.control ||
      this.last?.title !== coach.current?.title || this.last?.detail !== coach.current?.detail || this.lastDevice !== device;
    this.last = coach.current;
    this.lastDevice = device;
    return different;
  }

  private hide() {
    this.panel.hidden = true;
    this.active?.classList.remove('teaching');
    this.active = undefined;
    this.signature = '';
    this.hud.classList.remove('guided');
  }

  paint(coach: Coach, device: Device, inverted: boolean) {
    const p = coach.current;
    if (!p) {
      if (!this.panel.hidden) this.hide();
      return;
    }
    const panel = this.panel;
    if (panel.dataset.waiting !== String(coach.waiting)) panel.dataset.waiting = String(coach.waiting);
    const key = [p.id, p.control, p.title, p.detail, device, inverted].join('|');
    if (this.signature === key) return;
    this.signature = key;
    this.hud.classList.add('guided');
    panel.hidden = false;
    panel.dataset.tip = p.id;
    panel.dataset.action = p.control;
    panel.dataset.input = device;
    this.active?.classList.remove('teaching');
    const target = steering.includes(p.control) ? 'stick' : p.control;
    this.active = device === 'touch' ? this.touch.querySelector<HTMLElement>('[data-control="' + target + '"]') ?? undefined : undefined;
    this.active?.classList.add('teaching');
    const [verb, name] = controlLabel(p.control, device, inverted, this.active?.textContent ?? '');
    panel.querySelector('button span')!.textContent = device === 'touch' ? '' : device === 'keys' ? 'H' : 'D-pad →';
    panel.querySelector('.lesson-heading span')!.textContent = verb;
    panel.querySelector('kbd')!.textContent = name;
    panel.querySelector('strong')!.textContent = p.title;
    const focus = device === 'keys' ? keys.target : device === 'pad' ? pad.target : 'Focus';
    panel.querySelector('p')!.textContent = p.detail.replace('{focus}', focus);
  }
}
