import type { Settings } from './progress';
import { clamp, damp } from './sim/course';
import { idle, type Command, type Pilot } from './sim/flight';

export type Action = Command | 'pause' | 'retry' | 'back' | 'center' | 'next' | 'prev' | 'accept' | 'left' | 'right' | 'skip-tip';
const keys: Record<string, Action> = {
  KeyE: 'pass', KeyQ: 'signal', Space: 'strike', KeyT: 'power', KeyF: 'target', KeyL: 'land',
  Escape: 'back', KeyP: 'pause', KeyR: 'retry', KeyC: 'center', Enter: 'accept', KeyH: 'skip-tip'
};
const padActions: Record<number, Action> = {
  0: 'strike', 1: 'back', 2: 'pass', 3: 'signal', 4: 'target', 5: 'power', 8: 'retry', 9: 'pause',
  10: 'land', 11: 'center', 12: 'prev', 13: 'next', 14: 'left', 15: 'right'
};
const dead = (n: number) => Math.sign(n) * Math.max(0, (Math.abs(n) - 0.14) / 0.86);

// Sensitivity sets the slope at the centre. All devices must retain the
// full control surface travel for the steep dive under a falling rider.
export function response(axis: number, sensitivity: number) {
  const x = clamp(axis, -1, 1);
  return x * (sensitivity + (1 - sensitivity) * Math.abs(x));
}

export class Controls {
  pilot: Pilot = { ...idle };
  private down = new Set<string>();
  private last = new Set<number>();
  private stick = { id: -1, x: 0, y: 0, dx: 0, dy: 0 };
  private steer = { id: -1, x: 0, y: 0, dx: 0, dy: 0 };
  private drag = { id: -1, x: 0, y: 0 };
  private pressed = new Map<number, string>();
  private nextMove = 0;
  private lookX = 0;
  private lookY = 0;
  private still = 0;
  device: 'keys' | 'pad' | 'touch' = matchMedia('(pointer:coarse)').matches ? 'touch' : 'keys';
  playing = false;
  viewing = false;
  look = { x: 0, y: 0, z: 0 };

  constructor(private settings: Settings, private act: (a: Action) => void) {
    const canvas = document.querySelector('canvas')!;
    const touch = document.getElementById('touch')!;
    window.addEventListener('keydown', e => {
      if (e.metaKey || e.altKey || ((e.ctrlKey && !this.playing) && e.code !== 'ControlLeft')) return;
      this.device = 'keys';
      const slider = e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement;
      if (!this.playing && slider && !['Escape', 'ArrowUp', 'ArrowDown'].includes(e.code)) return;
      if (e.code in keys || e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
      this.down.add(e.code);
      if (e.repeat) return;
      if (!this.playing) {
        const actions: Record<string, Action> = {
          Escape: 'back', Enter: 'accept', Space: 'accept', ArrowUp: 'prev', ArrowDown: 'next',
          ArrowLeft: 'left', ArrowRight: 'right', KeyR: 'retry', KeyP: 'pause'
        };
        if (actions[e.code]) this.act(actions[e.code]);
      } else if (keys[e.code]) this.act(keys[e.code]);
    });
    window.addEventListener('keyup', e => this.down.delete(e.code));
    window.addEventListener('pointerdown', e => {
      this.device = e.pointerType === 'touch' ? 'touch' : 'keys';
    }, true);
    canvas.addEventListener('contextmenu', e => e.preventDefault());
    canvas.addEventListener('pointerdown', e => {
      if (!this.viewing && !this.playing) return;
      canvas.setPointerCapture(e.pointerId);
      const d = this.viewing || e.button === 2 || e.pointerType === 'touch' ? this.drag : this.steer;
      Object.assign(d, { id: e.pointerId, x: e.clientX, y: e.clientY });
    });
    canvas.addEventListener('wheel', e => {
      if (this.viewing) this.look.z += Math.sign(e.deltaY) * 0.15;
    }, { passive: true });
    touch.addEventListener('pointerdown', e => {
      const button = (e.target as Element).closest<HTMLElement>('[data-control]');
      if (!button) return;
      e.preventDefault();
      button.setPointerCapture(e.pointerId);
      const key = button.dataset.control!;
      if (key === 'stick') {
        const box = button.getBoundingClientRect();
        Object.assign(this.stick, { id: e.pointerId, x: box.left + box.width / 2, y: box.top + box.height / 2 });
        this.move(e);
      } else if (['dash', 'brake', 'follow'].includes(key)) {
        this.pressed.set(e.pointerId, key);
        button.classList.add('held');
      } else this.act(key as Action);
    });
    window.addEventListener('pointermove', e => this.move(e));
    const stop = (e: PointerEvent) => {
      if (e.pointerId === this.stick.id) this.centerStick();
      if (e.pointerId === this.drag.id) this.drag.id = -1;
      if (e.pointerId === this.steer.id) Object.assign(this.steer, { id: -1, dx: 0, dy: 0 });
      const key = this.pressed.get(e.pointerId);
      if (key) {
        this.pressed.delete(e.pointerId);
        touch.querySelector('[data-control="' + key + '"]')?.classList.remove('held');
      }
    };
    window.addEventListener('pointerup', stop);
    window.addEventListener('pointercancel', stop);
    window.addEventListener('blur', () => this.clear());
  }

  private move(e: PointerEvent) {
    for (const d of [this.stick, this.steer]) {
      if (d.id !== e.pointerId) continue;
      const scale = d === this.stick ? Math.min(53, innerHeight * 0.115) : Math.min(innerWidth * 0.16, 170);
      const dx = e.clientX - d.x, dy = e.clientY - d.y;
      d.dx = dx / Math.max(scale, Math.abs(dx));
      d.dy = dy / Math.max(scale, Math.abs(dy));
      if (d === this.stick) {
        const nub = document.getElementById('nub');
        if (nub) nub.style.transform = 'translate(' + d.dx * scale * 0.7 + 'px,' + d.dy * scale * 0.7 + 'px)';
      }
    }
    if (e.pointerId !== this.drag.id) return;
    const k = 0.005 * this.settings.sensitivity;
    this.lookX += (e.clientX - this.drag.x) * k;
    this.lookY -= (e.clientY - this.drag.y) * k;
    Object.assign(this.drag, { x: e.clientX, y: e.clientY });
  }

  private centerStick() {
    Object.assign(this.stick, { id: -1, dx: 0, dy: 0 });
    const nub = document.getElementById('nub');
    if (nub) nub.style.transform = '';
  }

  clear() {
    // A dive or climb can end with the stick fully deflected. Wait for
    // neutral before treating it as input for the next menu.
    if (this.playing) this.nextMove = Infinity;
    this.down.clear();
    this.pressed.clear();
    this.centerStick();
    this.steer.id = this.drag.id = -1;
    this.steer.dx = this.steer.dy = this.lookX = this.lookY = 0;
    this.look.x = this.look.y = this.look.z = 0;
    document.querySelectorAll('#touch .held').forEach(el => el.classList.remove('held'));
    Object.assign(this.pilot, idle);
  }

  poll(dt: number) {
    const pad = navigator.getGamepads?.().find(p => p?.connected);
    const sticks = pad?.axes ?? [];
    const x = dead(sticks[0] || 0), y = dead(sticks[1] || 0);
    const rx = dead(sticks[2] || 0), ry = dead(sticks[3] || 0);
    const buttons = new Set<number>();
    pad?.buttons.forEach((b, i) => { if (b.pressed || b.value > 0.5) buttons.add(i); });
    if (pad && (buttons.size || x || y || rx || ry)) this.device = 'pad';
    for (const b of buttons) {
      if (!this.last.has(b) && padActions[b]) this.act(!this.playing && b === 0 ? 'accept' : padActions[b]);
    }
    this.last = buttons;
    if (!this.playing) {
      this.nextMove -= dt;
      if (Math.abs(x) < 0.5 && Math.abs(y) < 0.5) this.nextMove = 0;
      else if (this.nextMove <= 0) {
        this.act(Math.abs(x) > Math.abs(y) ? (x > 0 ? 'right' : 'left') : (y > 0 ? 'next' : 'prev'));
        this.nextMove = 0.26;
      }
    }
    const key = (...codes: string[]) => codes.some(code => this.down.has(code));
    const held = (action: string) => Array.from(this.pressed.values()).includes(action);
    const factor = this.settings.sensitivity;
    const turn = +key('KeyD', 'ArrowRight') - +key('KeyA', 'ArrowLeft');
    const lift = +key('KeyS', 'ArrowDown') - +key('KeyW', 'ArrowUp');
    this.pilot.turn = clamp(turn + response(x + this.stick.dx + this.steer.dx, factor), -1, 1);
    this.pilot.lift = clamp(lift + response(y + this.stick.dy + this.steer.dy, factor), -1, 1) * (this.settings.invert ? -1 : 1);
    this.pilot.dash = key('ShiftLeft', 'ShiftRight') || held('dash') || buttons.has(7);
    this.pilot.brake = key('ControlLeft', 'ControlRight', 'KeyB') || held('brake') || buttons.has(6);
    this.pilot.follow = key('KeyG') || held('follow') || buttons.has(13);
    const pan = this.lookX + (rx * 2.8 + (this.viewing ? turn * 1.56 : 0)) * dt * factor;
    const tilt = this.lookY - ry * 1.9 * dt * factor;
    this.lookX = this.lookY = 0;
    if (this.viewing) {
      this.look.x += pan;
      this.look.y = clamp(this.look.y + tilt, -0.65, 1);
      this.look.z = clamp(this.look.z + (Number(buttons.has(6)) - Number(buttons.has(7))) * dt, -1, 1);
      return;
    }
    if (pan || tilt || this.drag.id >= 0) this.still = 1.25;
    this.still -= dt;
    this.look.x = clamp(this.look.x + pan, -Math.PI, Math.PI);
    this.look.y = clamp(this.look.y + tilt, -1.12, 1.42);
    if (this.still <= 0) {
      this.look.x = damp(this.look.x, 0, 4.7, dt);
      this.look.y = damp(this.look.y, 0, 4.7, dt);
    }
  }
}
