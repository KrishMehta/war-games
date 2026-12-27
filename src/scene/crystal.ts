import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import { PI, TAU } from '../sim/course';
import { finish } from '../world/atmosphere';
import { directions } from '../world/light';
import { V } from './kit';

export function crystalEgg(): T.Object3D {
  const egg = new T.Group();
  egg.name = 'First Wing crystal';
  const radius = (y: number) => 0.438 * Math.sqrt(1 - y * y) * (1 - y * 0.187);
  const crystal = new T.SphereGeometry(1, 16, 14);
  const points = crystal.getAttribute('position');
  for (let i = 0; i < points.count; i++) {
    const y = points.getY(i);
    const a = Math.atan2(points.getX(i), points.getZ(i)) + 0.168 * (Math.floor(i / 17) % 2);
    const r = radius(y);
    points.setXYZ(i, r * Math.sin(a), y * 0.63, r * Math.cos(a));
  }
  // Trace into a second set of facets on the inside. This
  // keeps the sky glints and luminous core without a full transmission pass.
  const glass = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec3 local, view, world;
      void main() {
        local = position;
        world = (modelMatrix*vec4(position,1.)).xyz;
        view = (vec4(cameraPosition-world,0.)*modelMatrix).xyz;
        gl_Position = projectionMatrix*viewMatrix*vec4(world,1.);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 local, view, world;
      ${directions}
      // Trace through an ellipsoid in unit-sphere coordinates. Dispersion
      // shifts only the far facets, leaving the rim and metal cage sharp.
      float refracted(vec3 p, vec3 eye, vec3 n, float eta) {
        vec3 ray = normalize(refract(-eye,n,eta)*vec3(1.,.694,1.));
        vec3 farSide = normalize(p-2.*dot(ray,p)*ray);
        vec3 facet = normalize(floor(farSide*5.+.5) + .24*farSide);
        vec3 inner = reflect(ray,facet);
        float horizon = .5+.5*dot(inner,normalize(vec3(-.38,.82,.41)));
        float cut = abs(dot(inner,vec3(.82,.34,-.39)));
        float gleam = pow(clamp(cut,0.,1.),18.);
        return .024+1.05*horizon*horizon*horizon + 2.8*gleam + .12*smoothstep(.6,.63,horizon);
      }
      void main() {
        vec3 n = normalize(cross(dFdx(local),dFdy(local)));
        vec3 eye = normalize(view);
        vec3 p = normalize(local * vec3(1.,.694,1.));
        vec3 prism = vec3(refracted(p,eye,n,.663), refracted(p,eye,n,.652), refracted(p,eye,n,.633));
        float face = clamp(dot(n,eye),0.,1.);
        float rim = pow(1.-face,2.5);
        vec3 ice = vec3(.004,.016,.043)+vec3(.055,.39,.62)*prism*prism;
        vec3 normal = normalize(cross(dFdx(world),dFdy(world)));
        vec3 sky = reflect(normalize(world-cameraPosition),normal);
        float light = max(0.,dot(sky,sun));
        float gleam = max(0.,dot(sky,normalize(vec3(-.6,.72,.34))));
        ice += vec3(4.4,3.9,3.1)*pow(light,57.)+vec3(1.81,2.02,2.49)*pow(gleam,39.);
        ice += vec3(.057,.064,.081)*max(0.,sky.y) + vec3(.44,1.48,2.56)*rim;
        ice += vec3(.51,.76,.81)*pow(max(0.,1.-length(cross(eye,local))*2.3),3.);
        gl_FragColor = vec4(ice,.94+.06*rim);
        ${finish}
      }`
  });
  const filigree: T.BufferGeometry[] = [];
  for (const y of [-0.95, -0.89, -0.74, 0.81, 0.91]) {
    filigree.push(new T.TorusGeometry(radius(y), 0.016, 5, 28).rotateX(PI / 2).translate(0, y * 0.63, 0));
  }
  for (let j = 0; j < 6; j++) {
    const a = TAU * j / 6 + 0.32;
    filigree.push(new T.TorusGeometry(0.061, 0.011, 5, 14).scale(0.68, 1.52, 1).translate(0, 0, 0.449).rotateY(a));
    for (const dir of [-1, 1]) {
      const path = [];
      for (let k = 0; k <= 18; k++) {
        const u = k / 18, y = 1.9 * u - 0.95;
        const a = TAU * j / 6 + dir * 0.324 * Math.sin(u * PI * 2) + u * 0.64;
        const r = radius(y);
        path.push(V(r * Math.sin(a), y * 0.63, r * Math.cos(a)));
      }
      filigree.push(new T.TubeGeometry(new T.CatmullRomCurve3(path), 18, 0.013, 5));
    }
  }
  // A chased crown, with a riveted bezel at each crossing.
  filigree.push(new T.SphereGeometry(0.14, 20, 5).scale(1, 0.39, 1).translate(0, 0.594, 0));
  filigree.push(new T.TorusGeometry(0.071, 0.01, 5, 24).rotateX(PI / 2).translate(0, 0.643, 0));
  for (let j = 0; j < 18; j++) {
    filigree.push(new T.SphereGeometry(0.012, 5, 3).translate(0.115, 0.628, 0).rotateY(TAU * j / 18));
  }
  for (let j = 0; j < 6; j++) {
    const angle = TAU * j / 6 + 0.32;
    filigree.push(new T.SphereGeometry(0.047, 6, 4).scale(0.68, 1.63, 0.47)
      .translate(0, 0, 0.456).rotateY(angle));
  }
  const gold = new T.MeshStandardMaterial({
    color: 0xffc269, metalness: 0.77, roughness: 0.24, emissive: 0x7d3811, emissiveIntensity: 0.22
  });
  egg.add(new T.Mesh(crystal, glass), new T.Mesh(mergeGeometries(filigree), gold));
  return egg;
}

// The crystal is returned on the courier's far hip. Build the saddle
// straps in seat coordinates so the fittings move with the cantle.
export function sling() {
  const cargo = new T.Group();
  cargo.name = 'Crystal sling';
  const egg = crystalEgg();
  egg.position.set(-0.79, 0.2, -0.49);
  egg.rotation.set(-0.175, 0.13, 0.245);
  egg.updateMatrix();
  cargo.add(egg);
  const bands: T.BufferGeometry[] = [], fittings: T.BufferGeometry[] = [];
  const ring = (y: number, width: number) => {
    const r = 0.438 * Math.sqrt(1 - y*y) * (1 - y * 0.187);
    return new T.TorusGeometry(r + 0.009, width, 8, 36)
      .rotateX(PI/2).translate(0, y * 0.63, 0).applyMatrix4(egg.matrix);
  };
  bands.push(ring(-0.64, 0.044));
  for (const y of [-0.694, -0.585]) fittings.push(ring(y, 0.014));
  const loop = (x: number, y: number, z: number) => {
    const p = V(x, y, z).applyMatrix4(egg.matrix);
    fittings.push(new T.TorusGeometry(0.058, 0.013, 7, 18)
      .rotateY(-0.91).translate(p.x, p.y, p.z));
    return p;
  };
  for (const side of [-1, 1]) {
    const lower = loop(-0.233, -0.4, 0.315 * side);
    const upper = loop(-0.207, 0.489, 0.13 * side);
    const edge = V(-0.34, -0.04, 0.31 * side).applyMatrix4(egg.matrix);
    const tether = V(-0.18, 0.11, -0.4 + 0.084 * side);
    const line = new T.CatmullRomCurve3([
      lower, edge, V(-0.31, 0.26, 0.227 * side).applyMatrix4(egg.matrix),
      upper, V(-0.054, 0.535, 0.223 * side).applyMatrix4(egg.matrix),
      V(0.169, 0.527, 0.173 * side).applyMatrix4(egg.matrix),
      V(-0.467, 0.415, -0.479 + 0.135 * side), tether
    ]);
    bands.push(new T.TubeGeometry(line, 37, 0.029, 7));
    fittings.push(new T.TorusGeometry(0.071, 0.014, 7, 16).rotateY(0.21)
      .translate(tether.x, tether.y, tether.z));
    for (let i = 1; i < 5; i++) {
      const p = line.getPoint(i / 7.6);
      const ferrule = new T.CylinderGeometry(0.032, 0.032, 0.027, 9);
      ferrule.applyQuaternion(new T.Quaternion().setFromUnitVectors(V(0, 1, 0), line.getTangent(i / 7.6)));
      fittings.push(ferrule.translate(p.x, p.y, p.z));
    }
    for (const end of [lower, upper]) {
      fittings.push(new T.SphereGeometry(0.03, 7, 5).translate(end.x, end.y, end.z));
    }
  }
  const leather = new T.MeshStandardMaterial({ color: 0x542d20, roughness: 0.65 });
  const copper = new T.MeshStandardMaterial({ color: 0xd8a257, metalness: 0.72, roughness: 0.29 });
  cargo.add(new T.Mesh(mergeGeometries(bands), leather), new T.Mesh(mergeGeometries(fittings), copper));
  return cargo;
}
