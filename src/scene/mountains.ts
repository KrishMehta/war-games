import * as T from 'three';

import { clamp, ease, mix } from '../sim/course';
import { Ground } from '../sim/land';
import { noise, wallX } from '../sim/rock';
import { atmosphere } from '../world/atmosphere';
import { partition } from './cull';
import { random } from './kit';
import type { Stage } from './stage';

// Use the same air column as the mountain range on the close gneiss,
// preserving the original layered stone, normal maps and cast shadows.
function haze(rock: T.MeshStandardMaterial, time: T.IUniform) {
  const detail = rock.onBeforeCompile.bind(rock);
  rock.customProgramCacheKey = () => 'valley-' + rock.name;
  rock.onBeforeCompile = (shader, renderer) => {
    detail(shader, renderer);
    shader.uniforms.weatherTime = time;
    shader.fragmentShader =
      atmosphere +
      shader.fragmentShader.replace('#include <fog_fragment>', '').replace(
        '#include <opaque_fragment>',
        `
        outgoingLight = aerialPerspective(outgoingLight, cameraPosition - vViewPosition * mat3(viewMatrix));
        #include <opaque_fragment>
      `
      );
  };
}

// Weather the exposed strata to the same slate as the climbing face.
// Share the valley shader and its live textures at every quality tier.
function ridgeMaterial(valley: T.ShaderMaterial, stone: T.MeshStandardMaterial) {
  return new T.ShaderMaterial({
    uniforms: { ...valley.uniforms, gneiss: { value: stone.map } },
    vertexShader: valley.vertexShader,
    fragmentShader:
      'uniform sampler2D gneiss;\n' +
      valley.fragmentShader.replace(
        'color = mix(color,crag,steep);',
        `
        vec2 veins = vec2(vWorld.z*.927-vWorld.y*.23, vWorld.y*.8-vWorld.x*.42+vWorld.z*.24);
        vec3 grain = texture2D(gneiss, veins*vec2(.092,.14) + .25*variation.rg).rgb;
        float close = 1. - smoothstep(45., 172., distance(vWorld,cameraPosition));
        vec3 mantle = (vWorld - vec3(-20.,22.,-23.))*vec3(1.,.81,.83);
        float wall = 1. - smoothstep(36., 78., length(mantle) + 18.*(variation.b-.5));
        float luma = dot(crag, vec3(.28, .53, .19));
        vec3 slate = vec3(.82, .96, 1.24) * luma;
        color = mix(crag, slate, wall*.95) * mix(1., clamp(.71+6.*grain.g,.54,1.71), close*.89);
      `
      )
  });
}

// A single height field continues from the summit beneath the valley
// floor on every side. Sample the abrupt change of gradient at the foot
// of the switchbacks more densely than the broad back of the mountain.
function slope(land: Ground) {
  const rock = new T.BufferGeometry();
  const axes: number[] = [];
  for (let x = -310; x < 100; x += Math.abs(x + 4) < 10 ? 0.8 : x < -75 ? 2.7 : 1.95) axes.push(x);
  const stride = axes.length,
    nz = 248,
    count = stride * (nz + 1);
  const p = new Float32Array(count * 3),
    light = new Uint8Array(count * 3);
  const buried = new Uint8Array(count);
  const faces: number[] = [];
  const rand = random(705);
  for (let j = 0; j <= nz; j++)
    for (let i = 0; i < stride; i++) {
      const k = j * stride + i;
      const z = -319 + (556 * (j + 0.37 * (rand() - 0.5))) / nz;
      const width = i + 1 < stride ? axes[i + 1] - axes[i] : 0;
      const x = axes[i] + width * 0.33 * (rand() - 0.5);
      let y = land.ridge(x, z);
      // Back the detailed climbing wall with a parallel slope just
      // inside its surveyed profile, leaving the switchbacks clear.
      const under = ease(Math.min(22 - z, z + 63, x + 47, -x + 3) / 10);
      if (under > 0) {
        let low = -7,
          high = 61;
        for (let n = 0; n < 8; n++) {
          const mid = (high + low) / 2;
          if (wallX(mid, z) < x + 3.7) high = mid;
          else low = mid;
        }
        y = mix(y, Math.min(y, low), under);
      }
      p.set([x, Math.max(-310, y), z], k * 3);
      // The valley's steep ledges overhang its elevation samples.
      // Stop only below the lowest riverbed, even on the coarse mesh.
      buried[k] = Number(y < -292);
      if (!i || !j) continue;
      const a = k - stride - 1;
      if (buried[a] && buried[k] && buried[a + 1] && buried[k - 1]) continue;
      if (rand() < 0.5) faces.push(a, k - 1, k, a, k, a + 1);
      else faces.push(a, k - 1, a + 1, a + 1, k - 1, k);
    }
  rock.setAttribute('position', new T.BufferAttribute(p, 3));
  rock.setAttribute('uv', new T.BufferAttribute(new Float32Array(2 * count), 2));
  rock.setIndex(faces);
  rock.computeVertexNormals();
  const normal = rock.attributes.normal;
  // Bake ambient occlusion and the sun-facing horizon into the same
  // exposure channels as the original valley outcrops.
  for (let k = 0; k < count; k++) {
    if (buried[k]) continue;
    const x = p[k * 3],
      y = p[k * 3 + 1],
      z = p[k * 3 + 2];
    let sun = 1,
      shade = 0;
    const i = k % stride;
    for (let step = 2; i + step < stride && step <= 64; step *= 2) {
      const dx = axes[i + step] - x;
      const row = Math.round((dx * 0.71 * nz) / 556);
      const sample = k + step - row * stride;
      if (sample < 0) break;
      const occlusion = (p[3 * sample + 1] - y) / dx;
      sun = Math.min(sun, ease((0.46 - occlusion) / 0.3));
      if (i >= step && step <= 8) {
        const curvature = (p[3 * (k + step) + 1] + p[3 * (k - step) + 1] - 2 * y) / dx;
        shade = Math.max(shade, clamp(curvature) * 0.23);
      }
    }
    const shadeWall = ease(Math.max(0, -z - 47, z, x, -x - 32) / 61);
    const direct = sun * (0.21 + 0.72 * ease((y + 196) / 274)) * (0.21 + 0.79 * shadeWall);
    const sky = clamp(0.78 + normal.getY(k) * 0.22 - shade);
    light.set([255 * direct, 255 * sky, 0], k * 3);
  }
  rock.setAttribute('exposure', new T.BufferAttribute(light, 3, true));
  return rock;
}

// Seed the gentler shelves with the valley's spruce and larch. Use
// triangle centres so every trunk stays rooted on the rendered slope.
function grove(rock: T.BufferGeometry, trees: T.Mesh) {
  const rand = random(6431);
  const roots: number[] = [],
    forest: number[] = [];
  const { position, normal, exposure } = rock.attributes;
  const indices = rock.index!.array;
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i],
      b = indices[i + 1],
      c = indices[i + 2];
    if (normal.getY(a) + normal.getY(b) + normal.getY(c) < 2.19 || rand() > 0.53) continue;
    const x = (position.getX(a) + position.getX(b) + position.getX(c)) / 3;
    const z = (position.getZ(a) + position.getZ(b) + position.getZ(c)) / 3;
    if (x > -68 && z > -143 && z < 26) continue;
    const y = (position.getY(a) + position.getY(b) + position.getY(c)) / 3;
    if (y < -128 || noise(x * 0.029, z * 0.039) < 0.29 + rand() * 0.3) continue;
    roots.push(x, y - 0.72, z);
    forest.push(4.3 + 9.4 * rand(), Math.floor(rand() * 8), exposure.getX(a));
  }
  const g = new T.InstancedBufferGeometry();
  g.setAttribute('position', trees.geometry.attributes.position);
  g.setIndex(trees.geometry.index);
  g.setAttribute('root', new T.InstancedBufferAttribute(new Float32Array(roots), 3));
  g.setAttribute('tree', new T.InstancedBufferAttribute(new Float32Array(forest), 3));
  g.instanceCount = roots.length / 3;
  g.boundingSphere = rock.boundingSphere!.clone();
  g.boundingSphere.radius += 15;
  const mesh = new T.Mesh(g, trees.material);
  mesh.name = 'Summit pines';
  mesh.renderOrder = 140;
  return mesh;
}

export function mountain(stage: Stage) {
  const land = new Ground(stage.world.samples);
  stage.escarpment.anchor(land);
  const solid = (node: T.Object3D) => {
    if (node instanceof T.Mesh) {
      const g = node.geometry;
      land.includeRoofs(g.attributes.position.array, g.index.array);
    }
  };
  stage.world.castle.traverse(solid);
  const lawn = stage.course.root.getObjectByName('The presentation field') as T.Mesh;
  const bluff = stage.course.root.getObjectByName('The shoulder of the peak') as T.Mesh;
  const p = lawn.geometry.attributes.position;
  // Lay the outer edge of the grass over the stone lip. The summit's
  // two original meshes used different row spacings and heights.
  for (let i = 0; i < p.count;) {
    let last = i;
    while (last + 1 < p.count && p.getZ(last + 1) === p.getZ(i)) last++;
    for (let j = i; j <= last; j++) {
      const rim = ease(1 - (p.getX(last) - p.getX(j)) / 3);
      p.setY(j, mix(p.getY(j), 51.245, rim));
      p.setX(j, p.getX(j) + 0.07 * rim);
    }
    i = last + 1;
  }
  lawn.geometry.computeVertexNormals();
  solid(lawn);
  solid(bluff);
  const crag = stage.scene.getObjectByName('Fractured rock 0') as T.Mesh<T.BufferGeometry, T.ShaderMaterial>;
  const trees = stage.scene.getObjectByName('Fir, spruce and larch 5') as T.Mesh;
  haze(stage.kit.mat.strata, crag.material.uniforms.weatherTime);
  haze(stage.kit.mat.grass, crag.material.uniforms.weatherTime);
  const rock = slope(land);
  rock.computeBoundingSphere();
  const mesh = new T.Mesh(rock, ridgeMaterial(crag.material, stage.kit.mat.strata));
  mesh.name = 'Gauntlet ridge';
  mesh.renderOrder = crag.renderOrder;
  stage.escarpment.root.add(...partition(mesh), grove(rock, trees));
  return land;
}
