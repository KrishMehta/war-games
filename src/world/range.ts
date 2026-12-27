import {
  BufferGeometry,
  Float32BufferAttribute,
  Mesh,
  ShaderMaterial,
  Uint16BufferAttribute,
  type Texture
} from 'three';

import { artBuffer } from '../art';
import { asset, atmosphere, distantVertex, finish, sampler } from './atmosphere';

const columns = 257,
  rows = 129,
  sectors = 6;

function sector(field: Int16Array, index: number, step: number) {
  const xyz: number[] = [];
  const uv: number[] = [];
  const triangles: number[] = [];
  const stride = (columns - 1) / step + 1;
  for (let r = 0; r < rows; r += step) {
    const v = r / (rows - 1);
    const radius = 970 + v * 2130;
    for (let c = 0; c < columns; c += step) {
      const u = c / (columns - 1);
      const angle = Math.PI * ((u + index) / 3 - 1 / 9);
      const h = field[(index * rows + r) * columns + c] / 16;
      xyz.push(Math.sin(angle) * radius, h, -Math.cos(angle) * radius);
      uv.push(u, 1 - v);
      const i = xyz.length / 3 - 1;
      if (r && c) {
        triangles.push(i - stride - 1, i - stride, i - 1, i - 1, i - stride, i);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(xyz, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geometry.setIndex(new Uint16BufferAttribute(triangles, 1));
  geometry.computeBoundingSphere();
  return geometry;
}

export async function alpineRange(weatherTime: { value: number }, quality: number, stone: Promise<Texture>) {
  const mapName = (q: number, i: number) => asset((q > 1 ? 'peak' : 'ridge') + i + '.webp');
  const [field, cliff, ...textures] = await Promise.all([
    artBuffer(asset('relief.bin')).then(data => {
      const grid = new Int16Array(data);
      if (grid.length !== rows * columns * sectors) throw new Error('Invalid alpine relief');
      return grid;
    }),
    stone,
    ...Array.from({ length: sectors }, (_, i) => sampler.loadAsync(mapName(quality, i)))
  ] as const);
  const stride = (q: number) => (q > 1 ? 1 : 2);
  let q = quality;
  let disposed = false;
  const meshes = textures.map((map: Texture, index: number) => {
    map.anisotropy = 4;
    const material = new ShaderMaterial({
      uniforms: { weatherTime, radiance: { value: map }, stone: { value: cliff } },
      vertexShader: distantVertex,
      fragmentShader: /* glsl */ `
        ${atmosphere}
        varying vec2 vUv;
        varying vec3 vWorld;
        uniform sampler2D radiance;
        uniform sampler2D stone;
        void main() {
          // A radial DEM compresses almost the whole face of a vertical
          // cliff into a few texels. Unroll its strata along the ridge and
          // project broken rock across the slope at two physical scales.
          float bed = vWorld.y*.0064 + dot(vWorld.xz,vec2(.0023,-.0014));
          vec2 p = vec2(vUv.x*13. + bed*.17,bed);
          vec3 fracture = texture2D(stone,p).rgb;
          vec2 across = vec2(vWorld.x-.72*vWorld.z,vWorld.y+.48*vWorld.x+.32*vWorld.z);
          vec3 grain = texture2D(stone,across*.0184+.035*(fracture.gb-.5)).rgb;
          vec3 texel = texture2D(radiance,vUv+.0021*(fracture.gb-.5)).rgb;
          vec3 world = texel * texel * 1.62;
          float snow = smoothstep(.22,.63,texel.b);
          float seam = 2.87*(fracture.r-.5)+1.84*(grain.r-.5);
          float lip = .79*(fracture.b-.5)+.55*(grain.g-.5);
          float cleft = clamp(seam+lip,-.79,.72);
          world *= 1.+(1.-.64*snow)*cleft;
          // Frost settles on upward-facing lips and is swept away from
          // the exposed walls. Keep sunlight from the supplied sky bake.
          float ice = smoothstep(284.,625.,vWorld.y) * (1.-snow);
          float drift = smoothstep(.61,.86,grain.r + .57*(fracture.r-.5)+.63*(fracture.b-.5));
          world += vec3(.124,.178,.232)*ice*drift;
          world *= mix(vec3(1.),vec3(.875,.973,1.086),snow*(1.-smoothstep(.24,.75,texel.r)));
          gl_FragColor = vec4(aerialPerspective(world, vWorld), 1.);
          ${finish}
        }
      `
    });
    const mesh = new Mesh(sector(field, index, stride(q)), material);
    mesh.name = 'High alpine ridgeline ' + index;
    mesh.renderOrder = 200;
    return mesh;
  });
  return {
    meshes,
    setQuality(next: number) {
      if (stride(next) === stride(q)) return;
      q = next;
      meshes.forEach((mesh, i) => {
        mesh.geometry.dispose();
        mesh.geometry = sector(field, i, stride(q));
        const slot = mesh.material.uniforms.radiance;
        sampler.load(mapName(next, i), map => {
          if (disposed || stride(next) !== stride(q)) return map.dispose();
          slot.value.dispose();
          map.anisotropy = 4;
          slot.value = map;
        });
      });
    },
    dispose() {
      disposed = true;
      for (const mesh of meshes) mesh.material.uniforms.radiance.value.dispose();
    }
  };
}
