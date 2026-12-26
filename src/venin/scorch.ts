import * as T from 'three';
import { random } from '../scene/kit';
import { clamp, ease, TAU } from '../sim/course';

// Encode a charred patch, glowing forks and their penumbra on the same
// roof decal. All four roofs share a texture and rotate it independently.
export function fracture() {
  const n = 256,
    data = new Uint8Array(n * n * 4);
  const rand = random(6213);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const r = Math.hypot(x - 128, y - 128);
      const a = Math.atan2(y - 128, x - 128);
      const dark = ease((118 - r + 7 * Math.sin(13 * a) + 4 * Math.sin(29 * a)) / 84);
      const i = 4 * (y * n + x);
      data[i] = dark * 232;
      data[i + 3] = 255;
    }
  function fork(x: number, y: number, angle: number, reach: number, width: number, depth: number) {
    const steps = Math.ceil(reach * 1.8);
    const deviation = rand() * 6.28;
    let noise = 0;
    for (let i = 0; i < steps; i++) {
      const f = i / steps;
      if (i % 7 === 0) noise = (rand() - 0.5) * 0.98;
      const a = angle + 0.23 * Math.sin(f * 13 + deviation) + noise;
      x += 0.57 * Math.cos(a);
      y += 0.57 * Math.sin(a);
      if (Math.hypot(x - 128, y - 128) > 124) break;
      if (depth > 0 && (i === Math.floor(steps * 0.37) || i === Math.floor(steps * 0.64)))
        fork(
          x,
          y,
          a + (rand() > 0.5 ? -1 : 1) * (0.49 + rand() * 0.73),
          (0.28 + rand() * 0.19) * reach,
          width * 0.58,
          depth - 1
        );
      const w = width * (1 - 0.79 * f);
      const pad = Math.ceil(w * 4.5);
      for (let j = Math.max(0, Math.floor(y - pad)); j <= Math.min(n - 1, y + pad); j++) {
        for (let k = Math.max(0, Math.floor(x - pad)); k <= Math.min(n - 1, x + pad); k++) {
          const d = Math.hypot(k - x, j - y) / w;
          const ix = 4 * (j * n + k);
          data[ix] = Math.max(data[ix], 247 * clamp(1 - d * 0.25));
          data[ix + 1] = Math.max(data[ix + 1], 255 * clamp(1.4 - d));
          data[ix + 2] = Math.max(data[ix + 2], 246 * clamp(1 - d * 0.23) ** 2);
        }
      }
    }
  }
  for (let i = 0; i < 11; i++)
    fork(128, 128, ((i + rand() * 0.48) * TAU) / 11, 92 + 41 * rand(), 2.7 + 1.35 * rand(), 2);
  const tex = new T.DataTexture(data, n, n);
  tex.generateMipmaps = true;
  tex.minFilter = T.LinearMipmapLinearFilter;
  tex.magFilter = T.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

export function scar(texture: T.Texture, id: number) {
  const plane = new T.PlaneGeometry(5.04, 5.04);
  const material = new T.ShaderMaterial({
    uniforms: { map: { value: texture }, clock: { value: 0 }, heat: { value: 0 } },
    depthWrite: false,
    transparent: true,
    vertexShader: `
      varying vec2 coord;
      void main(){
        coord=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }
    `,
    fragmentShader: `
      varying vec2 coord;
      uniform sampler2D map;
      uniform float clock,heat;
      void main(){
        vec3 crack=texture2D(map,coord).rgb;
        float r=length(coord-.5);
        float pulse=.71+.32*pow(.5+.5*sin(24.*r+clock*4.41),3.);
        float strength=(crack.g*2.33+crack.b*.547)*pulse+.378*(1.-smoothstep(.012,.377,r));
        vec3 pigment=vec3(.016,.005,.008)+vec3(1.,.022,.009)*strength*heat;
        gl_FragColor=vec4(pigment,max(crack.r,crack.g));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  });
  const mesh = new T.Mesh(plane, material);
  mesh.name = 'Scorched roof ' + id;
  mesh.renderOrder = 13;
  mesh.rotation.set(-Math.PI / 2, 0, id * 1.68);
  return mesh;
}
