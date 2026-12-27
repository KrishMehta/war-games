import {
  Box3,
  BufferGeometry,
  Float32BufferAttribute,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  ShaderMaterial,
  Sphere,
  Uint16BufferAttribute,
  Uint8BufferAttribute,
  Vector3,
  type Texture
} from 'three';

import { artBuffer } from '../art';
import { forts, lake, lakeRadius } from '../sim/posts';
import { asset, atmosphere, finish, sampler } from './atmosphere';
import { canopyMap, spruceBoughs } from './canopy';
import { waterFragment, waterVertex } from './water';
import { directions } from './light';
import { outcrops } from './outcrops';
import { passingShade, valleyLight } from './shade';

const resolution = 320;
const span = resolution / 4;
const creek = -274;

function position(u: number) {
  const t = u * 2 - 1;
  return t * (440 + 930 * t * t);
}

function ordinate(x: number) {
  // Inverse of the non-uniform ground grid.
  const f = Math.sqrt(440 / 2790);
  return 0.5 + f * Math.sinh(Math.asinh((3 * x) / (880 * f)) / 3);
}

const packed = (url: string) => artBuffer(asset(url));

class Ground {
  readonly offsets: Float32Array;
  readonly currents: Int8Array;
  readonly axis = Float32Array.from({ length: resolution + 1 }, (_, i) => position(i / resolution));

  constructor(
    readonly samples: Int16Array,
    readonly incident: Uint8Array,
    public step: number
  ) {
    if (samples.length !== (resolution + 1) ** 2) throw new Error('Incomplete terrain');
    const offset = samples.length * 3;
    if (incident.length < offset || (incident.length - offset) % 6 !== 0)
      throw new Error('Incomplete mountain lighting');
    const source = new DataView(incident.buffer, incident.byteOffset, incident.byteLength);
    this.currents = new Int8Array(samples.length * 2);
    for (let i = offset; i < incident.length; i += 6) {
      const x = source.getUint16(i, true),
        z = source.getUint16(i + 2, true);
      if (x > resolution || z > resolution) throw new Error('Invalid river tangent');
      const k = z * (resolution + 1) + x;
      this.currents[k * 2] = source.getInt8(i + 4);
      this.currents[k * 2 + 1] = source.getInt8(i + 5);
    }
    this.offsets = new Float32Array(samples.length * 2);
    // Erosion exposes tilted beds and ledges. Horizontal displacements let
    // steep folds project past the slope underneath, including overhangs.
    for (let i = 0; i < samples.length; i++) {
      const x = position((i % (resolution + 1)) / resolution);
      const z = position(Math.floor(i / (resolution + 1)) / resolution);
      const y = samples[i] / 32;
      const steep = Math.max(0, 1 - incident[3 * i + 2] / 190);
      let amp = Math.min(1, Math.max(0, (y - creek - 12) / 28)) * steep;
      if (
        (Math.abs(x - 44) < 14 && Math.abs(z + 169) < 13) ||
        (Math.abs(x - 326) < 19 && Math.abs(z + 218) < 18) ||
        (Math.abs(x - 146) < 15 && Math.abs(z - 295) < 15)
      )
        amp *= 0.07;
      const bed = y * 0.176 + x * 0.028 - z * 0.039;
      this.offsets[2 * i] = amp * (3.6 * Math.sin(bed) + 2.7 * Math.sin(z * 0.13 + x * 0.21));
      this.offsets[2 * i + 1] = amp * (3.2 * Math.cos(bed) + 3.1 * Math.sin(z * 0.23 - x * 0.1));
    }
  }

  at(u: number, v: number, channel = -1) {
    // Use the same diagonal as the index buffer. Bilinear interpolation can
    // suspend a fir above the ground where the soil drops away sharply.
    const n = this.step;
    const x = Math.min(resolution - n, Math.floor((u * resolution) / n) * n);
    const z = Math.min(resolution - n, Math.floor((v * resolution) / n) * n);
    const i = Math.max(0, z * (resolution + 1) + x);
    const j = i + n * (resolution + 1);
    const a = (u * resolution - x) / n;
    const b = (v * resolution - z) / n;
    const sample = (k: number) =>
      channel < 0
        ? this.samples[k] / 32
        : channel < 2
          ? this.offsets[2 * k + channel]
          : this.incident[3 * k + channel - 2] / 255;
    if (a + b < 1) return sample(i) * (1 - a - b) + sample(i + n) * a + sample(j) * b;
    return sample(j + n) * (a + b - 1) + sample(i + n) * (1 - b) + sample(j) * (1 - a);
  }

  canRoot(u: number, v: number) {
    // Test the displaced triangle itself. A gentle patch in the original
    // height field may become the lip of a sheer cliff after erosion.
    const n = this.step;
    const x = Math.floor((u * resolution) / n) * n;
    const z = Math.floor((v * resolution) / n) * n;
    const i = z * (resolution + 1) + x;
    const j = i + (resolution + 1) * n;
    const lo = u * resolution + v * resolution < x + z + n;
    const corner = lo ? i : j + n;
    const sign = lo ? 1 : -1;
    const xEnd = lo ? i + n : j,
      zEnd = lo ? j : i + n;
    const h = this.samples,
      shift = this.offsets;
    const dx = sign * (this.axis[x + n] - this.axis[x]);
    const dz = sign * (this.axis[z + n] - this.axis[z]);
    const a = dx + shift[2 * xEnd] - shift[2 * corner];
    const b = (h[xEnd] - h[corner]) / 32;
    const c = shift[2 * xEnd + 1] - shift[2 * corner + 1];
    const d = shift[2 * zEnd] - shift[2 * corner];
    const e = (h[zEnd] - h[corner]) / 32;
    const f = dz + shift[2 * zEnd + 1] - shift[2 * corner + 1];
    const nx = e * c - f * b,
      ny = f * a - d * c,
      nz = d * b - e * a;
    if (ny <= 0 || ny * ny < 0.52 * (nx * nx + nz * nz)) return false;
    return this.at(u, v, 4) > 0.48;
  }

  normal(x: number, z: number, out: Vector3) {
    // Use matching tangents at both sides of a chunk boundary.
    const n = this.step;
    const stride = resolution + 1;
    const u = Math.max(0, x - n),
      v = Math.min(resolution, x + n);
    const s = Math.max(0, z - n),
      t = Math.min(resolution, z + n);
    const west = z * stride + u,
      east = z * stride + v;
    const north = s * stride + x,
      south = t * stride + x;
    const h = this.samples,
      shift = this.offsets;
    const a = this.axis[v] - this.axis[u] + shift[2 * east] - shift[2 * west];
    const b = (h[east] - h[west]) / 32;
    const c = shift[2 * east + 1] - shift[2 * west + 1];
    const d = shift[2 * south] - shift[2 * north];
    const e = (h[south] - h[north]) / 32;
    const f = this.axis[t] - this.axis[s] + shift[2 * south + 1] - shift[2 * north + 1];
    return out.set(e * c - f * b, f * a - d * c, d * b - e * a).normalize();
  }

  surface(x: number, z: number, anchor: Vector3, up: Vector3, light: Vector3) {
    const u = ordinate(x),
      v = ordinate(z);
    anchor.set(x + this.at(u, v, 0), this.at(u, v), z + this.at(u, v, 1));
    this.normal(Math.round(u * resolution), Math.round(v * resolution), up);
    light.set(this.at(u, v, 2), this.at(u, v, 3), this.at(u, v, 4));
  }

  tile(index: number) {
    const step = this.step;
    const startX = (index % 4) * span;
    const startZ = Math.floor(index / 4) * span;
    const stride = span / step + 1;
    const positions = new Float32Array(stride * stride * 3);
    const normals = new Float32Array(stride * stride * 3);
    const up = new Vector3();
    const uvs = new Float32Array(stride * stride * 2);
    const light = new Uint8Array(stride * stride * 3);
    const indices: number[] = [];
    let i = 0;
    for (let z = startZ; z <= startZ + span; z += step) {
      const v = z / resolution;
      for (let x = startX; x <= startX + span; x += step, i++) {
        const u = x / resolution;
        const k = z * (resolution + 1) + x;
        positions[3 * i] = position(u) + this.offsets[2 * k];
        positions[3 * i + 1] = this.samples[k] / 32;
        positions[3 * i + 2] = position(v) + this.offsets[2 * k + 1];
        this.normal(x, z, up).toArray(normals, 3 * i);
        light[3 * i] = this.incident[3 * k];
        light[3 * i + 1] = this.incident[3 * k + 1];
        light[3 * i + 2] = this.incident[3 * k + 2];
        uvs[2 * i] = u;
        uvs[2 * i + 1] = 1 - v;
        if (x !== startX && z !== startZ) {
          indices.push(i - stride - 1, i - 1, i - stride, i - stride, i - 1, i);
        }
      }
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
    geometry.setAttribute('normal', new Float32BufferAttribute(normals, 3));
    geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
    geometry.setAttribute('exposure', new Uint8BufferAttribute(light, 3, true));
    geometry.setIndex(new Uint16BufferAttribute(indices, 1));
    geometry.computeBoundingSphere();
    return geometry;
  }

  channel() {
    const xyz: number[] = [];
    const depth: number[] = [];
    const flow: number[] = [];
    const indices: number[] = [];
    const n = this.step;
    const emit = (x: number, z: number, h: number) => {
      xyz.push(position(x / resolution), creek, position(z / resolution));
      depth.push(creek - h, 0);
      const k = z * (resolution + 1) + x;
      flow.push(this.currents[k * 2] / 127, this.currents[k * 2 + 1] / 127, this.incident[k * 3] / 255);
    };
    for (let z = 0; z < resolution; z += n) {
      for (let x = 0; x < resolution; x += n) {
        if (Math.abs(position(x / resolution)) > 760 || Math.abs(position(z / resolution)) > 870) continue;
        const i = z * (resolution + 1) + x,
          j = i + n * (resolution + 1);
        const h = this.samples;
        if (Math.min(h[i], h[i + n], h[j], h[j + n]) >= creek * 32) continue;
        const offset = xyz.length / 3;
        emit(x, z, h[i] / 32);
        emit(x + n, z, h[i + n] / 32);
        emit(x, z + n, h[j] / 32);
        emit(x + n, z + n, h[j + n] / 32);
        indices.push(offset, offset + 2, offset + 1, offset + 1, offset + 2, offset + 3);
      }
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(xyz, 3));
    geometry.setAttribute('uv', new Float32BufferAttribute(depth, 2));
    geometry.setAttribute('current', new Float32BufferAttribute(flow, 3));
    geometry.setIndex(indices);
    return geometry;
  }
}

export function overhangsCourt(root: Vector3, height: number, post: (typeof forts)[number]) {
  const crown = Math.min(3.8, height * 0.15);
  return root.y + height > post.y - 0.3 &&
    Math.abs(root.x - post.x) < 39.5 + crown && Math.abs(root.z - post.z) < 32 + crown;
}

function conifers(pack: Uint16Array, ground: Ground, q: number) {
  const batches = Array.from({ length: 16 }, () => ({
    origins: [] as number[],
    meta: [] as number[],
    bounds: new Box3()
  }));
  const point = new Vector3();
  for (let i = 0; i < pack.length; i += 4) {
    const u = pack[i] / 65535,
      v = pack[i + 1] / 65535;
    const x = position(u),
      z = position(v);
    const height = (pack[i + 2] / 32) * (0.84 + (0.42 * ((pack[i] ^ pack[i + 1]) & 255)) / 255);
    const y = ground.at(u, v);
    if (y < creek + 1 || !ground.canRoot(u, v)) continue;
    if (q === 0 && (height < 9 || x * x + z * z > 690 ** 2)) continue;
    if (q === 1 && x * x + z * z > 780 ** 2) continue;
    const cell = Math.floor(u * 4) + Math.floor(v * 4) * 4;
    const { origins, meta, bounds } = batches[cell];
    point.set(x + ground.at(u, v, 0), y - 0.79, z + ground.at(u, v, 1));
    // The map includes the unoccupied plateau underneath both border
    // forts. Keep the clearing only as large as a protruding crown.
    if (forts.some(p => overhangsCourt(point, height, p))) continue;
    // This basin lies beneath the summit rock on the training map.
    // During deployment that rock is replaced by a higher water table.
    if (
      point.y < lake.y &&
      point.y + height > lake.y &&
      Math.abs(x - lake.x) < 163 &&
      Math.abs(z - lake.z) < 127 &&
      lakeRadius(point.x, point.z) < 1.05
    )
      continue;
    bounds.expandByPoint(point);
    origins.push(point.x, point.y, point.z);
    meta.push(height, pack[i + 3] & 255, (pack[i + 3] >> 8) / 255);
  }
  return batches.map(({ origins, meta, bounds }, i) => {
    const geometry = new InstancedBufferGeometry();
    geometry.setAttribute(
      'position',
      new Float32BufferAttribute(
        [-0.5, 0, 0, 0.5, 0, 0, -0.5, 1, 0, 0.5, 1, 0, -0.5, 0, 1, 0.5, 0, 1, -0.5, 1, 1, 0.5, 1, 1],
        3
      )
    );
    const near = [5, 6, 9, 10].includes(i);
    geometry.setIndex(near ? [0, 1, 2, 2, 1, 3, 4, 5, 6, 6, 5, 7] : [0, 1, 2, 2, 1, 3]);
    geometry.setAttribute('root', new InstancedBufferAttribute(new Float32Array(origins), 3));
    geometry.setAttribute('tree', new InstancedBufferAttribute(new Float32Array(meta), 3));
    geometry.instanceCount = origins.length / 3;
    geometry.boundingBox = bounds.expandByScalar(29);
    geometry.boundingSphere = bounds.getBoundingSphere(new Sphere());
    return geometry;
  });
}

export async function valley(
  weatherTime: { value: number },
  weather: Promise<Texture>,
  stone: Promise<Texture>,
  quality: number
) {
  const group = new Group();
  const imageName = (q: number) => asset(q > 1 ? 'strata.webp' : 'slopes.webp');
  const [heights, groves, strata, firs, cliff, lighting, flow] = await Promise.all([
    packed('valley.bin'),
    packed('groves.bin'),
    sampler.loadAsync(imageName(quality)),
    sampler.loadAsync(asset('firs.webp')),
    stone,
    packed('insolation.bin'),
    weather
  ]);
  cliff.anisotropy = 4;
  const step = (q: number) => (q > 1 ? 1 : 2);
  const ground = new Ground(new Int16Array(heights), new Uint8Array(lighting), step(quality));
  const forest = new Uint16Array(groves);
  strata.anisotropy = 4;
  const texture = { value: strata };
  const sunlight = valleyLight();
  const stands = conifers(forest, ground, quality);
  const canopy = { value: canopyMap(ground.axis, ground.samples, stands, quality) };
  const uniforms = { weatherTime, canopy, flow: { value: flow }, ...sunlight.uniforms };
  const land = new ShaderMaterial({
    uniforms: { ...uniforms, strata: texture, cliff: { value: cliff } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      attribute vec3 exposure;
      varying vec3 vWorld, vNormal, vClimate;
      void main() {
        vUv = uv;
        vNormal = normal;
        vClimate = exposure;
        vWorld = position;
        gl_Position = projectionMatrix * viewMatrix * vec4(position,1.);
      }
    `,
    fragmentShader: /* glsl */ `
      ${atmosphere}
      varying vec2 vUv;
      varying vec3 vWorld, vNormal, vClimate;
      uniform sampler2D strata;
      uniform sampler2D cliff;
      uniform sampler2D flow;
      uniform sampler2D canopy;
      ${passingShade}
      void main() {
        vec3 flatNormal = normalize(cross(dFdx(vWorld),dFdy(vWorld)));
        vec3 face = normalize(mix(vNormal,flatNormal,vUv.x<=0. ? .34 : .17));
        float steep = 1. - smoothstep(.42,.87,min(face.y,vClimate.z));
        vec3 terrain = texture2D(strata,vUv,steep * 2.).rgb;
        vec2 scale = vec2(vWorld.x + .59*vWorld.z, vWorld.y - .38*vWorld.z);
        vec3 variation = texture2D(flow,scale*vec2(.0041,.0063)).rgb;
        vec3 detail = texture2D(flow,scale*.024).rgb;
        vec3 color = terrain * terrain * (.58+.53*variation.b+.44*detail.g);

        // Give the whole slope a coherent bed angle. Low-frequency
        // folding preserves the scanned fractures through the bend.
        vec3 fold = textureLod(flow,vWorld.xz*.00181 + vWorld.y*.00083,4.3).rgb;
        vec3 warp = vWorld*.0127 + .17*(fold-.5) + .027*(variation-.5);
        warp.y += .21*warp.x - .16*warp.z;
        vec3 west = texture2D(cliff,warp.zy + vec2(.172,.47)).rgb;
        vec3 north = texture2D(cliff,warp.xy).rgb;
        vec3 cap = texture2D(cliff,warp.xz-.39).rgb;
        vec3 blend = face*face;
        blend *= blend;
        blend /= dot(blend,vec3(1.));
        vec3 stone = blend.x*west + blend.y*cap + blend.z*north;
        // G and B hold the tangent slopes of each projection. Convert
        // those components to world space before combining the normals.
        vec3 grad = vec3(0.,west.b-.5,west.g-.5)*blend.x
                  + vec3(cap.g-.5,0.,cap.b-.5)*blend.y
                  + vec3(north.g-.5,north.b-.5,0.)*blend.z;
        vec2 smallUV = vec2(vWorld.x-.72*vWorld.z,vWorld.y+.41*vWorld.x+.22*vWorld.z);
        vec3 fine = texture2D(cliff,smallUV*vec2(.054,.049)+.028*variation.rg).rgb;
        grad += .41*vec3(fine.g-.5,fine.b-.5,.5-fine.g);
        vec3 normalMap = normalize(face+2.26*(grad-face*dot(grad,face)));
        float recess = smoothstep(.22,.62,stone.r+.25*(fine.r-.5));
        float relief = clamp(.99+3.55*(stone.r-.5)+1.96*(fine.r-.5),.16,1.97);
        relief *= .58+.53*recess;

        vec2 forest = texture2D(canopy,.5+vWorld.xz/2048.).ba;
        forest *= (1.-step(vUv.x,0.))*smoothstep(.27,.63,face.y);
        float shadow = (.018 + .982*vClimate.x)*(1.-.83*forest.y);
        float direct = max(0.,dot(normalMap,sun)) * shadow;
        vec3 sky = vec3(.21,.31,.435)*vClimate.y*(.58+.49*normalMap.y);
        vec3 light = sky + vec3(1.16,.733,.39)*direct;
        float mineral = smoothstep(.22,.77,.58*variation.r+.42*fold.b+.16*(detail.g-.5));
        vec3 vein = mix(vec3(.094,.107,.121),vec3(.254,.216,.172),mineral);
        float lichen = smoothstep(.52,.79,mix(face.y,normalMap.y,.51)*.49+.63*fold.r+.24*(variation.r-.5));
        vec3 crag = mix(vein,vec3(.066,.094,.047),lichen*.92)*light*relief;
        // The climbing wall adds the original summit gneiss at this line.
        color = mix(color,crag,steep);
        color *= 1.-.66*forest.x;
        color *= 1.-.53*forest.y*vClimate.x*(1.-steep);
        float waterline = vUv.x<0. ? -141. : -274.;
        float gravel = 1.-smoothstep(1.,8.,vWorld.y-waterline+4.*(variation.r-.5));
        float wet = 1.-smoothstep(.07,1.74,vWorld.y-waterline+.48*(detail.r-.5));
        color = mix(color,vein*light*relief*1.32,gravel*.82);
        color *= 1.-.44*wet;
        color *= valleyShade(vWorld, vClimate.x);
        gl_FragColor = vec4(aerialPerspective(color,vWorld), 1.);
        ${finish}
      }
    `
  });
  const tiles = Array.from({ length: 16 }, (_, i) => {
    const tile = new Mesh(ground.tile(i), land);
    tile.renderOrder = 130;
    tile.name = 'Wooded highlands ' + i;
    return tile;
  });
  const ridges = outcrops(ground, quality, creek).map((geometry, i) => {
    const mesh = new Mesh(geometry, land);
    mesh.name = 'Fractured rock ' + i;
    mesh.renderOrder = 129;
    return mesh;
  });
  const river = new Mesh(
    ground.channel(),
    new ShaderMaterial({ uniforms, vertexShader: waterVertex, fragmentShader: waterFragment })
  );
  river.name = 'Glacial river and tributaries';
  river.renderOrder = 135;
  const branches = spruceBoughs();
  const foliage = new ShaderMaterial({
    uniforms: { ...uniforms, branches: { value: branches }, firs: { value: firs } },
    vertexShader: /* glsl */ `
      ${directions}
      attribute vec3 root;
      attribute vec3 tree;
      varying vec2 vUv;
      varying vec3 vWorld;
      varying vec4 vPlant, vLight;
      uniform float weatherTime;
      void main() {
        vec3 view = normalize(cameraPosition-root);
        vec3 lateral = vec3(view.z,0.,-view.x)/max(.0001,length(view.xz));
        float seed = fract(root.x*.727+root.z*.38);
        float width = tree.x * (.368+.19*seed);
        float crown = position.z;
        float h = position.y;
        vec3 local = lateral * (position.x * width);
        local.y = h * tree.x;
        float v = (192. + (19. + 273.*h)) / 512.;
        if (crown>.5) {
          // Open a foreshortened cap over the lowest whorl as the camera
          // climbs above it. A low pass sees only the upright silhouette.
          local += vec3(-lateral.z,0.,lateral.x) * ((.5-h)*width);
          local *= smoothstep(.29,.83,view.y)*.87;
          local.y = tree.x * .34;
          v = (32. + h*128.) / 512.;
        }
        float gust = sin(.96*weatherTime+root.x*.26+root.z*.13) * .089;
        float lean = (.5 - seed)*tree.x*.064 + gust;
        vWorld = root + local + vec3(lean,0.,lean*.23)*local.y/tree.x;
        vUv = vec2((tree.y+position.x*.89+.5)/8.,v);
        vPlant = vec4(position.x*2.,h,crown,seed);
        vLight = vec4(tree.y,tree.z,dot(view,sun),dot(lateral,sun));
        gl_Position = projectionMatrix*viewMatrix*vec4(vWorld,1.);
      }
    `,
    fragmentShader: /* glsl */ `
      ${atmosphere}
      varying vec2 vUv;
      varying vec3 vWorld;
      varying vec4 vPlant, vLight;
      uniform sampler2D firs;
      uniform sampler2D branches;
      uniform sampler2D flow;
      ${passingShade}
      void main() {
        vec4 needles = texture2D(firs,vUv,-.57);
        float x = vPlant.x, h = vPlant.y, crown = vPlant.z, seed = vPlant.w;
        vec4 bough = texture2D(branches, vec2((vLight.x+.5+.5*x)/8.,h),-.36);
        float alpha = mix(bough.a,needles.a,crown);
        if (alpha<.32) discard;
        vec3 sampleTip = bough.rgb/max(.18,bough.a);
        vec3 base = mix(vec3(.037,.065,.048),vec3(.094,.111,.064),vLight.x/7.);
        if (vLight.x>6.5) base = vec3(.192,.108,.039);
        float lift = mix(h,.68-.26*length(vec2(x,2.*h-1.)),crown);
        float value = (.18+lift*1.29) * (.78+.38*seed);
        vec2 outward = mix(sampleTip.gb*2.-1.,vec2(x,.5-h),crown);
        float direct = max(0.,.19+vLight.w*outward.x+vLight.z*outward.y);
        float transmission = smoothstep(.42,.95,-vLight.z)*(.23+.86*abs(outward.x));
        vec3 sky = vec3(.35,.454,.54)*(.59+.54*lift);
        vec3 key = vec3(1.47,.83,.38)*vLight.y*(direct+transmission);
        float tip = mix(.01+1.78*sampleTip.r,1.,crown);
        vec3 color = base * (sky+key) * value * tip * (.55+needles.r);
        if (h<.11 && crown<.5 && abs(x)<.056) color = vec3(.018,.013,.009);
        color *= valleyShade(vWorld,vLight.y);
        gl_FragColor = vec4(aerialPerspective(color,vWorld),1.);
        ${finish}
      }
    `
  });
  const pines = stands.map((geometry, i) => {
    const mesh = new Mesh(geometry, foliage);
    mesh.name = 'Fir, spruce and larch ' + i;
    mesh.renderOrder = 140;
    return mesh;
  });
  group.name = 'The lower valley';
  group.add(...tiles, ...ridges, river, ...pines);
  let q = quality;
  let disposed = false;
  return {
    group,
    samples: ground.samples,
    shade: sunlight.shade,
    elevation: (x: number, z: number) => ground.at(ordinate(x), ordinate(z)),
    setQuality(next: number) {
      if (next === q || (q > 1 && next > 1)) return;
      const replace = step(q) !== step(next);
      const rebuildRidges = replace || q === 0 || next === 0;
      q = next;
      if (replace) {
        ground.step = step(q);
        river.geometry.dispose();
        river.geometry = ground.channel();
        tiles.forEach((tile, i) => {
          tile.geometry.dispose();
          tile.geometry = ground.tile(i);
        });
        sampler.load(imageName(q), map => {
          if (disposed || step(q) !== step(next)) return map.dispose();
          texture.value.dispose();
          map.anisotropy = 4;
          texture.value = map;
        });
      }
      if (rebuildRidges)
        outcrops(ground, q, creek).forEach((geometry, i) => {
          ridges[i].geometry.dispose();
          ridges[i].geometry = geometry;
        });
      const rebuilt = conifers(forest, ground, q);
      canopy.value.dispose();
      canopy.value = canopyMap(ground.axis, ground.samples, rebuilt, q);
      rebuilt.forEach((geometry, i) => {
        pines[i].geometry.dispose();
        pines[i].geometry = geometry;
      });
    },
    dispose() {
      disposed = true;
      texture.value.dispose();
      branches.dispose();
      firs.dispose();
      canopy.value.dispose();
    }
  };
}
