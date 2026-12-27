import * as T from 'three';

import { gryphon } from '../creatures/gryphon';
import { blueprint, type Blueprint, type Instance, type Kind } from '../creatures/rig';
import { wyvern } from '../creatures/wyvern';
import { clamp, ease, PI } from '../sim/course';
import type { Bird } from './flock';

function pose(
  model: Blueprint,
  actor: Instance,
  slot: number,
  p: Bird,
  t: number,
  power: number,
  fall: number,
  attack: number
) {
  const { bones, root, glow } = actor;
  const wyrm = model.kind === 'wyvern';
  const phase = slot * 2.39996 + (wyrm ? 1.02 : 0);
  const cycle = t * (wyrm ? 3.38 : 4.82) * (1 + 0.056 * Math.sin(phase)) + phase;
  const limp = ease(fall);
  const live = 1 - limp;
  const lunge = ease(attack) * live;
  const lift = clamp(power) * live;
  const bank = clamp(p.roll, -1.12, 1.12);
  const pitch = clamp(p.pitch, -1.4, 1.4);
  const beat = Math.sin(cycle);
  const steer = Math.sin(1.63 * t + phase);
  const flop = (slot % 2 ? -1 : 1) * limp;
  root.position.copy(p);
  root.rotation.set(-p.pitch, PI - p.yaw, p.roll, 'YXZ');

  const keel = bones[model.core];
  keel.position.y = -0.107 * lift * beat + 0.025 * steer * live;
  keel.rotation.set(
    -0.049 * lift * Math.cos(cycle) - 0.061 * lunge + 0.406 * limp,
    0.026 * steer + 0.22 * flop,
    -0.033 * bank + 0.978 * flop + 0.2 * limp * Math.cos(1.3 * t + phase)
  );
  bones[model.neck].rotation.set(
    0.081 * lift * beat + 0.098 * pitch - 0.077 * lunge + 0.39 * limp,
    -0.109 * bank + 0.045 * steer,
    -0.09 * bank
  );
  bones[model.throat].rotation.set(
    0.051 * Math.sin(cycle - 0.76) * lift + 0.12 * lunge + 0.28 * limp,
    -0.126 * bank,
    -0.047 * bank
  );
  bones[model.head].rotation.set(
    -0.064 * lift * Math.sin(cycle - 0.49) + 0.137 * pitch + 0.091 - lunge * 0.149 + 0.29 * limp,
    0.083 * live * Math.sin(0.829 * t + phase) - 0.12 * bank + 0.131 * flop,
    -0.297 * bank - 0.19 * flop
  );
  bones[model.jaw].rotation.x = (wyrm ? 0.044 : 0.012) + lunge * (wyrm ? 0.622 : 0.42) + limp * 0.239;
  if (glow) {
    // The sustaining fire goes dark before the body finishes falling.
    const pulse = 0.696 + 0.091 * Math.sin(t * 7 + phase) + lunge * (1.104 + 0.124 * Math.cos(t * 19));
    glow.color.setScalar((1 - ease(fall * 3.67)) * pulse);
  }
  if (actor.pressure) {
    const delay = cycle - 0.61;
    // On the recovery the flexible trailing edge spills air. Once the
    // link breaks the loose web flutters between the collapsing spars.
    actor.pressure[0] = -0.51 * lift * Math.cos(delay) + 0.11 * limp * Math.sin(13 * t + slot);
    actor.pressure[1] = -0.52 * lift * Math.sin(delay) - 0.21 * limp;
  }
  for (let i = 0; i < model.tail.length; i++) {
    const stroke = Math.sin(cycle - 0.56 * i);
    const sweep = Math.sin(t * 1.7 - 0.69 * i + phase);
    const f = i / model.tail.length;
    bones[model.tail[i]].rotation.set(
      (0.057 + 0.037 * f) * stroke * lift +
        0.032 * Math.sin(t * 1.67 - 0.74 * i + phase) +
        0.03 * pitch -
        0.21 * limp * stroke,
      live * (0.082 * sweep + bank * (0.15 - 0.23 * f)) + 0.137 * flop * Math.sin(t * 1.87 - i * 0.84),
      0.018 * bank
    );
  }
  // The elbow, wrist and outermost digits reverse one after another.
  // In a turn the inside wing gives up lift before the outside wing.
  for (const { side: s, shoulder, elbow, wrist, fingers } of model.wings) {
    const inside = -s * bank;
    const drive = lift * clamp(1 - 0.24 * inside, 0.72, 1.08);
    const tuck = limp * (0.82 + 0.154 * s) + Math.max(0, -pitch - 0.73) * 0.28 * live;
    const lag = Math.sin(cycle - 0.69);
    const tip = Math.sin(cycle - 1.212);
    const recovery = Math.max(0, Math.cos(cycle - 0.27)) * drive;
    // The wyvern's long inner finger still supports a web to the flank.
    // Sweep its wrist less on recovery so that neither hand crosses the tail.
    const fold = recovery * (wyrm ? 0.525 : 1);
    const feather = 0.038 * Math.sin(2.16 * t + phase + s * 0.37);
    bones[shoulder].rotation.set(
      0.069 * Math.cos(cycle) * drive,
      s * (0.027 + fold * 0.171 + tuck * 0.497 - 0.137 * lunge),
      s * (0.57 * beat * drive + 0.032 + feather - 0.096 * inside + 0.106 * lunge + tuck * (0.87 + 0.217 * s)),
      'YXZ'
    );
    bones[elbow].rotation.set(
      -0.027 * drive * lag,
      s * (-0.082 * fold - 0.323 * tuck),
      s * ((0.34 * lag - 0.206 * beat) * drive - 0.113 * recovery - 0.123 * tuck),
      'YXZ'
    );
    bones[wrist].rotation.set(
      0.178 * fold - 0.141 * lunge,
      s * (0.187 * fold + 0.347 * tuck + 0.052 * inside),
      s * (drive * (0.33 * tip - 0.203 * lag) - 0.168 * recovery - 0.096 + feather - 0.11 * lunge - 0.984 * tuck),
      'YXZ'
    );
    for (let i = 0; i < fingers.length; i++) {
      const flex = Math.sin(cycle - 1.63 - i * 0.085);
      const f = 1 - i * 0.174;
      // The eagle's unsupported primaries fan on recovery and twist
      // out of the current before the forearm reverses.
      const fan = wyrm ? 0 : 0.118 * drive * Math.cos(cycle - 1.48);
      bones[fingers[i]].rotation.set(
        0.057 * drive * flex + fan,
        s * (0.103 * recovery + 0.187 * tuck - fan * 0.62) * (1 - i * 0.447),
        s * (drive * (0.29 * flex - 0.188 * tip) + 0.029 * steer - 0.116 * tuck) * f,
        'YXZ'
      );
    }
  }
  for (const { side: s, hip, knee, foot, front } of model.legs) {
    const slack = Math.sin(t * 2.32 + s + phase);
    const reach = lunge * (front ? 1 : wyrm ? 0.83 : 0.24);
    // Haunches stay close to the body. The wyvern folds its long toes
    // behind the hock and opens them again as it commits to the dive.
    const trail = live - lunge;
    bones[hip].rotation.set(
      (front ? 0.178 : 0.073) * trail - 0.76 * reach - 0.243 * limp + 0.043 * steer,
      0.099 * s * limp,
      s * (0.071 + reach * 0.13 + 0.062 * slack)
    );
    bones[knee].rotation.x = (front ? 0.257 : wyrm ? 0.236 : 0.099) * trail - 0.904 * reach - 0.62 * limp + 0.086 * slack;
    bones[foot].rotation.x = (wyrm ? 1.124 : 0.212) * trail + 1.032 * reach + 0.431 * limp - 0.057 * steer;
  }
  if (model.rider) {
    const { back, head, scarf } = model.rider;
    bones[back].rotation.set(
      0.089 * beat * lift + 0.176 * lunge + 0.137 * limp,
      -0.12 * bank,
      0.167 * bank + 0.171 * flop
    );
    bones[head].rotation.set(-0.073 * beat * lift + 0.163 * pitch, -0.137 * bank, -0.316 * bank);
    bones[scarf].rotation.set(
      0.167 * Math.sin(t * 14 + phase) + 0.124 * beat * lift,
      0.239 * bank + 0.075 * Math.sin(t * 9),
      0.053 * steer
    );
  }
}

export class Creatures {
  readonly root = new T.Group();
  private models: Partial<Record<Kind, Blueprint>> = {};
  private slots: Record<Kind, Instance[]> = { gryphon: [], wyvern: [] };

  constructor(scene: T.Scene) {
    this.root.name = 'Beyond the wards';
    scene.add(this.root);
  }

  begin() {
    for (const group of this.root.children) group.visible = false;
  }

  /** Optionally build both meshes at the deployment briefing. */
  prepare() {
    this.model('gryphon');
    this.model('wyvern');
  }

  private model(kind: Kind) {
    return (this.models[kind] ??= blueprint(kind, kind === 'gryphon' ? gryphon() : wyvern()));
  }

  fly(kind: Kind, slot: number, p: Bird, t: number, power: number, fall: number, attack: number) {
    const model = this.model(kind);
    const pool = this.slots[kind];
    let actor = pool[slot];
    if (!actor) {
      actor = pool[slot] = model.spawn();
      actor.root.name = kind + ' ' + slot;
      actor.root.scale.setScalar(1 + 0.048 * Math.sin(slot * 2.4));
      this.root.add(actor.root);
    }
    actor.root.visible = true;
    pose(model, actor, slot, p, t, power, fall, attack);
  }

  /** Call after fly to aim effects from the posed upper jaw. */
  mouth(kind: Kind, slot: number, out: T.Vector3) {
    const model = this.models[kind],
      actor = this.slots[kind][slot];
    if (!model || !actor?.root.visible) return undefined;
    const head = actor.bones[model.head];
    return head.localToWorld(out.set(...model.mouth).applyMatrix4(actor.skeleton.boneInverses[model.head]));
  }

  dispose() {
    for (const pool of Object.values(this.slots))
      pool.forEach(actor => {
        actor.skeleton.dispose();
        actor.glow?.dispose();
        actor.web?.dispose();
      });
    for (const model of Object.values(this.models)) model.dispose();
    this.root.clear();
    this.root.removeFromParent();
    this.models = {};
    this.slots = { gryphon: [], wyvern: [] };
  }
}
