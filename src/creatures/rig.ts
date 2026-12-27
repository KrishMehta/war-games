import * as T from 'three';

import { Armature, Shell, type Point3, type Weight } from '../drake/loft';
import { rigMembrane, type PanelChart } from '../drake/membrane';
import { clamp } from '../sim/course';
import { surface } from './surfaces';

export const sides = [-1, 1];
export type Kind = 'gryphon' | 'wyvern';
export type Wing = {
  side: number;
  shoulder: number;
  elbow: number;
  wrist: number;
  fingers: number[];
};
export type Leg = {
  side: number;
  front: boolean;
  hip: number;
  knee: number;
  foot: number;
};

export class Rig {
  readonly art = new Armature();
  readonly core = this.art.add([0, 0, 0], -1, 'Keel');
  readonly body = new Shell();
  readonly wing = new Shell();
  readonly fire = new Shell();
  readonly wings: Wing[] = [];
  readonly panels: PanelChart[] = [];
  readonly legs: Leg[] = [];
  neck!: number;
  throat!: number;
  head!: number;
  jaw!: number;
  tail: number[] = [];
  rider?: { back: number; head: number; scarf: number };
  mouth!: Point3;

  chain(points: Point3[], parent: number, name: string) {
    return points.map((p, i) => (parent = this.art.add(p, parent, name + ' ' + i)));
  }
}

// Blend along a section by fractional joint index. The first and last
// joints extend beyond the chain, avoiding a hard seam at either end.
export function blend(chain: number[], at: number): Weight {
  const a = clamp(at, 0, chain.length - 1);
  const i = Math.min(chain.length - 2, Math.floor(a));
  return [chain[i], chain[i + 1], a - i];
}

export function blueprint(kind: Kind, rig: Rig) {
  const { art, body, wing, fire } = rig;
  art.bones[0].updateMatrixWorld(true);
  const rest = new T.Skeleton(art.bones);
  const wyrm = kind === 'wyvern';
  const parts = [
    body.mesh(surface(wyrm ? 'scale' : 'pelt'), rest, false),
    wing.mesh(surface(wyrm ? 'web' : 'feather'), rest, false)
  ];
  if (wyrm) rigMembrane(parts[1], rig.panels);
  if (fire.pos.length) parts.push(fire.mesh(new T.MeshBasicMaterial({ vertexColors: true }), rest, false));
  // Every instance shares geometry, maps and inverse bind transforms.
  // The blue light is local to each wyvern so it can die independently.
  const parents = art.bones.map(bone => art.bones.indexOf(bone.parent as T.Bone));
  function spawn() {
    const root = new T.Group();
    const bones = art.bones.map(bone => bone.clone(false));
    for (let i = 1; i < bones.length; i++) bones[parents[i]].add(bones[i]);
    root.add(bones[0]);
    const skeleton = new T.Skeleton(bones, rest.boneInverses);
    const meshes = parts.map((part, i) => {
      const mesh = new T.SkinnedMesh(part.geometry, i === 2 ? part.material.clone() : part.material);
      mesh.bind(skeleton, new T.Matrix4());
      mesh.boundingSphere = new T.Sphere(new T.Vector3(), wyrm ? 12 : 8);
      mesh.name = ['Body', 'Flight surfaces', 'Cold fire'][i];
      root.add(mesh);
      return mesh;
    });
    const glow = meshes[2]?.material as T.MeshBasicMaterial | undefined;
    const pressure = meshes[1].morphTargetInfluences;
    let web: T.MeshStandardMaterial | undefined;
    if (glow) {
      const source = parts[1].material as T.MeshStandardMaterial;
      web = source.clone();
      web.customProgramCacheKey = source.customProgramCacheKey;
      web.onBeforeCompile = source.onBeforeCompile;
      web.emissive = glow.color;
      meshes[1].material = web;
    }
    return { root, bones, skeleton, glow, pressure, web };
  }
  function dispose() {
    for (const mesh of parts) {
      mesh.geometry.dispose();
      const mat = mesh.material as T.MeshStandardMaterial;
      mat.map?.dispose();
      mat.normalMap?.dispose();
      mat.dispose();
    }
    rest.dispose();
  }
  // Discard the loft arrays after upload. The driver only needs joint indices.
  const { core, neck, throat, head, jaw, mouth, tail, wings, legs, rider } = rig;
  return { kind, core, neck, throat, head, jaw, mouth, tail, wings, legs, rider, spawn, dispose };
}

export type Blueprint = ReturnType<typeof blueprint>;
export type Instance = ReturnType<Blueprint['spawn']>;
