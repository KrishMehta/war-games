import { CanvasTexture, Vector3, Vector4 } from 'three';

import { blade, wing } from '../emblem';
import { ease, TAU, type Point } from '../sim/course';
import type { Mount } from './flock';
import { type Kit, random } from './kit';

// The red channel marks old brass. Green marks the wider cut beneath it.
// Canvas supplies only the plan of the inlay. The stone, shadows, roughness
// and reflected light are evaluated on the actual dressed blocks.
function rose(size: number) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, size, size);
  ctx.translate(size / 2, size / 2);
  ctx.scale(size / 16, size / 16);
  const tooth = new Path2D('M0 -6.74 L.16 -6.29 L0 -5.42 L-.16 -6.29 Z M0 -6.48 L-.053 -6.26 L0 -5.8 L.053 -6.26Z');
  const crest = new Path2D(wing), sword = new Path2D(blade);
  for (const recess of [true, false]) {
    const extra = recess ? .064 : 0;
    ctx.fillStyle = ctx.strokeStyle = recess ? '#0c0' : '#ff0';
    const arc = (radius: number, width: number, a = 0, b = TAU) => {
      ctx.lineWidth = width + extra;
      ctx.beginPath();
      ctx.arc(0, 0, radius, a, b);
      ctx.stroke();
    };
    for (const [r, w] of [[6.69,.03],[6.54,.042],[5.94,.023],[5.8,.028],[4.6,.022],[2.71,.051],[2.57,.016]]) arc(r, w);
    for (let i = 0; i < 48; i++) {
      ctx.save();
      ctx.rotate(i * TAU / 48);
      if (i % 6 === 0) {
        ctx.fill(tooth, 'evenodd');
        if (recess) {
          ctx.lineWidth = .068;
          ctx.stroke(tooth);
        }
        ctx.beginPath();
        ctx.moveTo(0, -5.34);
        ctx.lineTo(.048, -4.56);
        ctx.lineTo(0, i % 12 === 0 ? -2.86 : -3.71);
        ctx.lineTo(-.048, -4.56);
        ctx.fill();
      } else {
        const length = i % 3 === 0 ? .32 : .143;
        ctx.fillRect(-.014 - extra / 2, -6.41, .028 + extra, length);
      }
      if (i % 12 === 0) arc(4.82, .047, .092, TAU / 4 - .092);
      if (i % 6 === 3) arc(5.19, .026, -.19, .19);
      ctx.restore();
    }
    ctx.save();
    ctx.translate(0, .03);
    ctx.scale(.021,.021);
    ctx.translate(-110,-59);
    ctx.fill(sword, 'evenodd');
    ctx.fill(crest, 'evenodd');
    if (recess) {
      ctx.lineWidth = 5;
      ctx.stroke(sword);
      ctx.stroke(crest);
    }
    ctx.translate(220, 0);
    ctx.scale(-1, 1);
    ctx.fill(crest, 'evenodd');
    if (recess) ctx.stroke(crest);
    ctx.restore();
  }
  // Fine pits and worn patches survive only at close range.
  const rng = random(7498);
  for (let i = 0; i < 12000; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#0007' : '#0004';
    ctx.fillRect(14 * rng() - 7, 14 * rng() - 7, .012 + .067 * rng(), .007 + .023 * rng());
  }
  const map = new CanvasTexture(c);
  map.name = 'Inlaid summit compass';
  map.anisotropy = 4;
  return map;
}

const point = new Vector3();

// Keep the broad body shade separate from the moving contact at each
// individual foot. Altitude is measured from the local flagstone surface.
export function footprints(mount: Mount, origin: Point, feet: Vector4[], body: Vector4, start: number) {
  const { root, beast, scale } = mount;
  const p = root.position;
  const clearance = p.y - origin.y - 3.38 * scale;
  const active = root.visible && clearance < 9 && Math.hypot(p.x - origin.x, p.z - origin.z) < 12;
  body.set(p.x - origin.x, p.z - origin.z, 1 / (scale + .076 * Math.max(0, clearance)),
    active ? 1 - ease(clearance / 9) : 0);
  for (let j = 0; j < 4; j++) {
    const contact = feet[start + j];
    if (!active) {
      contact.w = 0;
      continue;
    }
    const limb = beast.limbs[j];
    beast.bones[limb.paw].getWorldPosition(point);
    const height = Math.max(0, point.y - origin.y - limb.foot[1] * scale - .015);
    contact.set(point.x - origin.x, point.z - origin.z, 1 / (scale + height * .64), 1 - ease(height / 1.9));
  }
}

export function landingStone(kit: Kit, origin: Point) {
  const feet = Array.from({ length: 10 }, () => new Vector4(0, 0, 1, 0));
  const body = [new Vector4(0, 0, 1, 0), new Vector4(0, 0, 1, 0)];
  const material = kit.mat.stone.clone();
  const inlay = rose(matchMedia('(pointer:coarse)').matches ? 768 : 1536);
  material.name = 'Bronze and schist';
  material.normalScale.setScalar(.94);
  material.customProgramCacheKey = () => 'summit-inlay';
  material.onBeforeCompile = shader => {
    shader.uniforms.engraving = { value: inlay };
    shader.uniforms.mineral = { value: kit.mat.schist.map };
    shader.uniforms.feet = { value: feet };
    shader.uniforms.body = { value: body };
    shader.vertexShader = 'varying vec2 stone;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', `
        #include <begin_vertex>
        stone=position.xz-vec2(${origin.x.toFixed(5)},${origin.z.toFixed(5)});
      `);
    shader.fragmentShader = /* glsl */ `
      varying vec2 stone;
      uniform sampler2D engraving, mineral;
      uniform vec4 feet[10], body[2];
    ` + shader.fragmentShader.replace('#include <color_fragment>', /* glsl */ `
      #include <color_fragment>
      vec2 crest=texture2D(engraving,stone*vec2(.0625,-.0625)+.5).rg;
      vec3 surface=texture2D(mineral,stone*.378).rgb;
      float grain=clamp((surface.g-.021)*4.6,-.21,.39);
      float inlay=crest.r*(.83+grain*.36);
      float groove=clamp(crest.g-crest.r,0.,1.);
      diffuseColor.rgb*=mix(vec3(.77,.86,.94),vec3(.53,.623,.73),smoothstep(5.91,6.62,length(stone)));
      diffuseColor.rgb*=(.87+grain)*(1.-.78*groove);
      diffuseColor.rgb=mix(diffuseColor.rgb, vec3(.62,.345,.121)*(.62+.83*grain),inlay);
    `).replace('#include <roughnessmap_fragment>', /* glsl */ `
      #include <roughnessmap_fragment>
      roughnessFactor=mix(.724+grain*.49,.46+grain*.34,inlay);
    `).replace('#include <metalnessmap_fragment>', /* glsl */ `
      #include <metalnessmap_fragment>
      metalnessFactor=inlay*.66;
    `).replace('#include <opaque_fragment>', /* glsl */ `
      float contact=0.;
      for(int i=0;i<10;i++){
        vec4 foot=feet[i];
        vec2 delta=(stone-foot.xy)*foot.z*vec2(1.02,.855);
        float d=dot(delta,delta);
        contact+=foot.w*(.54*exp(-4.76*d)+.185*exp(-1.08*d));
      }
      for(int i=0;i<2;i++){
        vec4 mass=body[i];
        vec2 delta=(stone-mass.xy)*mass.z*vec2(.42,.249);
        contact+=mass.w*.46*exp(-dot(delta,delta));
      }
      outgoingLight*=1.-min(.83,contact);
      #include <opaque_fragment>
    `);
  };
  return {
    material,
    update(hero: Mount, companion: Mount) {
      footprints(hero, origin, feet, body[0], 0);
      footprints(companion, origin, feet, body[1], 4);
      for (let i = 0; i < 2; i++) {
        const foot = feet[8 + i];
        const boot = body[0].w > 0 && hero.rider?.group.getObjectByName(i === 0 ? 'BootL' : 'BootR');
        if (!boot) {
          foot.w = 0;
          continue;
        }
        boot.getWorldPosition(point);
        foot.set(point.x - origin.x, point.z - origin.z, 4.1, 1 - ease((point.y - origin.y - .11) / .65));
      }
    }
  };
}
