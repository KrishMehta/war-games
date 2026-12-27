import * as T from 'three';

import { loadKit, V } from './kit';
import { createWorld } from '../world';
import { CourseArt } from './works';
import { createCliff } from './cliff';
import { type Point } from '../sim/course';
import { sunlight as lightVector } from '../world/light';
import { stageLight } from './lighting';

/** Small HDR lighting probe. The visible sky is supplied by the mountain scene. */
function skyProbe() {
  const w = 256, h = 128;
  const buf = new Uint16Array(w * h * 4);
  const dir = V();
  const sky = new T.Color(0x86b6ed), horizon = new T.Color(0xffdeb4);
  const ground = new T.Color(0x344352), snow = new T.Color(0xa8bed4);
  const sunset = new T.Color(0xffdfa6), sample = new T.Color();
  for (let y = 0; y < h; y++) {
    const v = ((y + .5) / h - .5) * Math.PI;
    for (let x = 0; x < w; x++) {
      const u = ((x + .5) / w - .5) * Math.PI * 2;
      dir.set(Math.cos(u) * Math.cos(v), Math.sin(v), Math.sin(u) * Math.cos(v));
      const facing = Math.max(0, dir.dot(lightVector));
      const altitude = Math.max(0, dir.y);
      const near = Math.pow(1 - altitude, 3);
      const ridge = .089 + .046 * Math.sin(6 * u) + .064 * Math.cos(11 * u) + .023 * Math.sin(19 * u);
      const open = T.MathUtils.smoothstep(dir.y - ridge, -.04, .07);
      const cloud = .81 + .1 * Math.sin(u * 4.1 + 7 * v) + .09 * Math.cos(u * 10 - v * 12);
      const shimmer = .055 + .53 * T.MathUtils.smoothstep(dir.y, -.32, .18);
      sample.copy(sky).lerp(horizon, near * (.39 + .51 * facing)).multiplyScalar(1.42 * cloud);
      sample.lerp(ground, 1 - open);
      sample.lerp(snow, shimmer * (1 - open) * .63);
      const sun = (facing ** 890 * 29 + facing ** 29 * 2.85) * (.43 + .57 * open);
      const off = (y * w + x) * 4;
      buf[off] = T.DataUtils.toHalfFloat(sample.r + sun * sunset.r);
      buf[off + 1] = T.DataUtils.toHalfFloat(sample.g + sun * sunset.g);
      buf[off + 2] = T.DataUtils.toHalfFloat(sample.b + sun * sunset.b);
      buf[off + 3] = T.DataUtils.toHalfFloat(1);
    }
  }
  const t = new T.DataTexture(buf, w, h, T.RGBAFormat, T.HalfFloatType);
  t.mapping = T.EquirectangularReflectionMapping;
  t.magFilter = t.minFilter = T.LinearFilter;
  t.needsUpdate = true;
  return t;
}

/** On GPUs without float render targets, the normal renderer cannot
 * prefilter an HDR map. Bake diffuse sky and progressively wider sun
 * reflections straight into a small 8-bit cubemap instead. */
function compactSky() {
  const dir = V(),
    sky = new T.Color(0xadd2ff),
    warm = new T.Color(0xffe1b3);
  const tone = new T.Color(),
    sun = new T.Color(0xffe8bd);
  const levels: T.CubeTexture[] = [];
  for (let size = 64, lod = 0; size >= 1; size >>= 1, lod++) {
    const rough = 1 - Math.sqrt(1 - Math.min(1, lod / 5));
    const blur = 0.075 + 0.91 * rough ** 1.6;
    const faces: T.DataTexture[] = [];
    for (let face = 0; face < 6; face++) {
      const data = new Uint8Array(size * size * 4);
      for (let y = 0; y < size; y++)
        for (let x = 0; x < size; x++) {
          const u = (2 * (x + 0.5)) / size - 1,
            v = (2 * (y + 0.5)) / size - 1;
          if (face === 0) dir.set(-1, -v, -u);
          if (face === 1) dir.set(1, -v, u);
          if (face === 2) dir.set(-u, 1, v);
          if (face === 3) dir.set(-u, -1, -v);
          if (face === 4) dir.set(-u, -v, 1);
          if (face === 5) dir.set(u, -v, -1);
          dir.normalize();
          const toward = Math.max(0, dir.dot(lightVector));
          const light = 0.075 + 1.075 * T.MathUtils.smoothstep(dir.y, -blur, blur);
          tone.copy(sky).lerp(warm, (1 - Math.abs(dir.y)) ** 4 * (0.48 + 0.46 * toward));
          tone.multiplyScalar(light);
          const halo = (toward ** (28 / (1 + 12 * rough ** 2)) * 2.4) / (1 + 11 * rough ** 2);
          const i = 4 * (size * y + x);
          data[i] = Math.min(255, (tone.r + sun.r * halo) * 112);
          data[i + 1] = Math.min(255, (tone.g + sun.g * halo) * 112);
          data[i + 2] = Math.min(255, (tone.b + sun.b * halo) * 112);
          data[i + 3] = 255;
        }
      faces.push(new T.DataTexture(data, size, size));
    }
    levels.push(new T.CubeTexture(faces));
  }
  const cube = levels[0];
  cube.name = 'Baked sky';
  cube.mipmaps = levels.slice(1);
  cube.generateMipmaps = false;
  cube.isPMREMTexture = true;
  cube.minFilter = T.LinearMipmapLinearFilter;
  cube.needsUpdate = true;
  return cube;
}

export function rendererFor(canvas: HTMLCanvasElement, antialias: boolean, preserve = false) {
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: preserve,
    alpha: false,
    stencil: false
  });
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.03;
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.shadowMap.enabled = true;
  return renderer;
}

export async function createStage(renderer: T.WebGLRenderer, q: number, progress: (n: number) => void = () => {}) {
  const scene = new T.Scene();
  scene.background = new T.Color(0xacc0c6);
  scene.fog = new T.FogExp2(0xb0c2ca, 0.0013);
  const hemi = new T.HemisphereLight(0xc1d9ff, 0x90786b, 1.5);
  const sun = new T.DirectionalLight(0xffdfae, 3.26);
  const rim = new T.DirectionalLight(0xc4daf9, 0.68);
  rim.position.set(-0.7, 0.5, 1);
  scene.add(sun, sun.target, hemi, rim);
  const hdr = renderer.extensions.has('EXT_color_buffer_float');
  scene.environment = hdr ? skyProbe() : compactSky();
  scene.environmentIntensity = hdr ? 0.56 : (0.52 * 255) / 112;
  sun.castShadow = true;
  sun.shadow.camera.near = 0.5;
  sun.shadow.camera.far = 115;
  sun.shadow.bias = -0.00021;
  sun.shadow.normalBias = 0.016;
  sun.shadow.radius = 1.6;
  const [kit, world] = await Promise.all([
    loadKit(Math.min(8, renderer.capabilities.getMaxAnisotropy()), n => progress(n * 0.64), q),
    createWorld(scene, q)
  ]);
  progress(0.72);
  const escarpment = createCliff(kit, scene);
  const course = new CourseArt(kit, scene);
  progress(0.87);
  const focus = V();
  const lighting = stageLight(scene, sun, rim, hemi);
  let sitting = -1;
  // Spend the whole shadow map on the rider during inspection. Resolve
  // the plaits and the small shadows they cast across the face.
  const fitShadows = () => {
    const close = sitting >= 0,
      sh = sun.shadow;
    const r = close ? 1.35 : [11, 13, 15, 17][q];
    Object.assign(sh.camera, { left: -r, right: r, top: r, bottom: -r, near: close ? 53 : 0.5, far: close ? 59 : 115 });
    sh.camera.updateProjectionMatrix();
    sh.normalBias = close ? 0.0015 : 0.016;
    sh.bias = close ? -0.00012 : -0.00021;
    sh.radius = close ? (q < 2 ? 2.4 : 4.6) : (q === 3 ? 2.45 : 1.73);
  };
  const setQuality = (level: number) => {
    q = level;
    kit.textures.setQuality(q);
    world.setQuality(q);
    escarpment.setQuality(q);
    const size = [768, 1280, 2048, 3072][q];
    const sh = sun.shadow;
    if (sh.mapSize.x !== size) {
      sh.map?.dispose();
      sh.map = null;
      sh.mapSize.set(size, size);
    }
    fitShadows();
  };
  setQuality(q);
  const update = (dt: number, t: number, camera: T.PerspectiveCamera, p: Point, wind: number) => {
    camera.getWorldDirection(focus).multiplyScalar(sitting >= 0 ? 0 : 3.8);
    focus.x += p.x;
    focus.y += p.y + (sitting >= 0 ? 1.02 : 1.2);
    focus.z += p.z;
    lighting.track(focus);
    course.update(t, wind, camera, sun);
    world.update(dt, t, camera);
  };
  const light = (index: number, summit: boolean, darkness: number, veil: number) => {
    const pose = summit ? -2 : index;
    if (pose !== sitting) {
      sitting = pose;
      fitShadows();
    }
    world.night.value = darkness;
    lighting.illuminate(sitting, darkness, veil);
  };
  return { scene, course, world, kit, sun, update, escarpment, setQuality, light };
}

export type Stage = Awaited<ReturnType<typeof createStage>>;
