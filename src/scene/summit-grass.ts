import {
  BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Mesh, MeshStandardMaterial, Vector3
} from 'three';

import { LIP, SUMMIT, TAU, type Point } from '../sim/course';
import { random } from './kit';

// Walk the sloping triangles of the field itself, leaving the swept
// stones and the final run of the climbing course clear.
export function summitGrass(field: BufferGeometry, landing: Point) {
  const rand = random(3159), index = field.index!, p = field.getAttribute('position');
  const positions: number[] = [], colours: number[] = [], bends: number[] = [], triangles: number[] = [];
  const a = new Vector3(), b = new Vector3(), c = new Vector3(), root = new Vector3();
  const straw = new Color(0xc99c57), green = new Color(0x6c853e), dry = new Color();
  function strip(x: number, y: number, z: number, angle: number, height: number, width: number, curl: number) {
    const first = positions.length / 3;
    const dx = Math.cos(angle), dz = Math.sin(angle);
    const exposure = .64 + rand() * .54;
    for (const t of [0, .61, 1]) {
      const bend = height * t * t;
      const layer = (.27 + .84 * t) * exposure;
      for (const side of [-1, 1]) {
        const w = width * side * (1 - .95 * t);
        positions.push(x + dx * w + dz * curl * bend + .16 * bend, y + height * t, z + dz * w - dx * curl * bend);
        colours.push(dry.r * layer, dry.g * layer, dry.b * layer);
        bends.push(bend);
      }
    }
    triangles.push(first, first+2, first+1, first+1, first+2, first+3,
      first+2, first+4, first+3, first+3, first+4, first+5);
  }
  for (let i = 0; i < index.count; i += 3) {
    a.fromBufferAttribute(p, index.getX(i));
    if (a.z < -LIP-43 || a.x < SUMMIT.x-19 || a.x > SUMMIT.x+15) continue;
    b.fromBufferAttribute(p, index.getX(i + 1));
    c.fromBufferAttribute(p, index.getX(i + 2));
    const area = Math.abs((a.x-b.x)*(a.z-c.z)-(a.x-c.x)*(a.z-b.z)) * .5;
    const density = 2.8 + 2.16 * Math.cos(.67*a.z + 1.34*a.x) + 1.3 * Math.cos(1.52*a.z - .31*a.x);
    const bunches = Math.floor(rand() + area * density);
    for (let j = 0; j < bunches; j++) {
      let u = rand(), v = rand();
      if (u + v > 1) { u = 1-u; v = 1-v; }
      root.copy(a).multiplyScalar(1-u-v).addScaledVector(b, u).addScaledVector(c, v);
      const { x, y, z } = root;
      if (z > -LIP-.32 || (z > -LIP-14 && Math.abs(x - SUMMIT.x) < (z > -LIP-6 ? 2.55 : 1.69))) continue;
      if (Math.hypot(x - landing.x, z - landing.z) <= 9.17 + rand() * .63) continue;
      const size = (.105 + rand() * .19) * (x < SUMMIT.x-13 ? 1.38 : 1);
      const hue = rand() * .63 + .26 + .16 * Math.cos(x-.64*z);
      const n = 5 + Math.floor(rand() * 6);
      for (let k = 0; k < n; k++) {
        const h = size * (.65 + rand() * .45);
        dry.copy(green).lerp(straw, hue * (.61 + rand() * .42));
        strip(x + (rand()-.5)*.107, y-.042, z + (rand()-.5)*.107,
          TAU * rand(), h, .009 + rand() * .014, .19 + rand() * .69);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colours, 3));
  geometry.setAttribute('bend', new Float32BufferAttribute(bends, 1));
  geometry.setIndex(triangles);
  geometry.computeVertexNormals();
  const material = new MeshStandardMaterial({
    vertexColors: true, side: DoubleSide, roughness: .93, forceSinglePass: true
  });
  const clock = { value: 0 };
  material.onBeforeCompile = shader => {
    shader.uniforms.fieldTime = clock;
    shader.vertexShader = 'uniform float fieldTime; attribute float bend;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', /* glsl */ `
        #include <begin_vertex>
        float pulse=.5+.5*sin(dot(position.xz,vec2(1.29,-.73))-fieldTime*3.41);
        float sway=.46*pulse+.12*sin(2.6*position.x+1.37*position.z-fieldTime*4.3);
        transformed.xz+=vec2(.72,-.31)*sway*bend;
        transformed.y-=.31*pulse*bend;
      `);
  };
  const mesh = new Mesh(geometry, material);
  mesh.name = 'Wind in the summit grasses';
  mesh.receiveShadow = true;
  return { mesh, clock };
}
