import * as T from 'three';

import { PI, TAU } from '../sim/course';
import { atmosphere, finish } from '../world/atmosphere';
import { random, V, type XYZ } from './kit';
import { buildingShade, masonryLight } from './masonry-light';

// Slots 0 to 15 share the academy's gutters, window lights and scale.
const ashlar = 0, pale = 1, light = 2, arrow = 3, lancet = 4, slate = 5, gate = 6, vault = 8,
  shadow = 9, gilt = 10, rose = 12, iron = 13, opening = 14, standard = 16, swallowtail = 17, blue = 18;

export function facade(atlas: T.Texture, wear: T.Texture, geometry: T.BufferGeometry, fort = false) {
  const shade = masonryLight(geometry, fort ? 512 : 320);
  return new T.ShaderMaterial({
    side: T.DoubleSide,
    uniforms: {
      weatherTime: { value: 0 }, stonework: { value: atlas }, wear: { value: wear }, night: { value: 0 },
      flash: { value: new T.Vector4(0, 0, 0, 0) }, masonryDepth: { value: shade.map }, projectionRect: { value: shade.projection },
      intact: { value: 1 }, isFort: { value: fort }
    },
    vertexShader: /* glsl */ `
      attribute vec4 tile;
      varying vec3 vWorld, vLocal;
      varying vec4 vTile;
      uniform float weatherTime;
      void main() {
        vTile = tile;
        vec3 local = position;
        if (tile.z == 17.) {
          float u = tile.x, v = tile.y;
          float wave = 8.8*u - 4.08*weatherTime + 1.8*v + modelMatrix[3].x;
          float curl = .88*sin(wave) + .28*sin(1.87*wave - 2.6*v);
          local.z += u*curl*1.28;
          local.y += u*(.56*cos(wave*.72) + .19*cos(wave*2.45)) - u*u*.62;
          local.x -= u*(.58 + .31*curl*curl);
        }
        if (tile.z == 16. || tile.z == 18.) {
          float ripple = sin(6.8*tile.y-3.95*weatherTime + tile.x*4.9 + position.z);
          local.xz += normalize(local.xz)*(.19+.15*ripple)*(1.-tile.y);
        }
        vLocal = local;
        vWorld = (modelMatrix * vec4(local, 1.)).xyz;
        gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.);
      }`,
    fragmentShader: /* glsl */ `
      ${atmosphere}
      ${buildingShade}
      uniform bool isFort;
      varying vec3 vWorld, vLocal;
      varying vec4 vTile;
      uniform sampler2D stonework;
      uniform sampler2D wear;
      uniform vec4 flash;
      // The same four ivory chevrons as the First Wing patrols. One, two
      // or three small lozenges below them identify the store from the air.
      vec3 cloth(vec2 uv, float slot) {
        vec3 dye = slot==18. ? vec3(.009,.021,.056) : vec3(.36,.007,.005);
        vec3 gold = vec3(.91,.543,.19);
        float edge = min(min(uv.x,1.-uv.x),min(uv.y,1.-uv.y));
        float trim = 1.-smoothstep(.002,.009,abs(edge-.057));
        float thread = 1.-smoothstep(.006,.015,abs(edge-.028));
        vec3 surface = mix(dye,gold,max(trim,thread));
        vec2 p = slot == 17. ? vec2(uv.x-.408,uv.y-.5) : vec2(.63-uv.y,uv.x-.5);
        float tip = p.x + .49*abs(p.y);
        float bars = 0.;
        for (int i=0; i<4; i++) {
          float x = tip+.103-.113*float(i);
          bars = max(bars,1.-smoothstep(.032,.041,abs(x)));
        }
        if (slot != 17.) {
          float n = floor((vTile.w-1.)*10.+.5);
          for (int i = 0; i < 3; i++) {
            float gem = abs(p.x-.318)+abs(p.y+.145*(n-1.)-.29*float(i))*.43;
            if (float(i)<n) surface = mix(surface,gold,1.-smoothstep(.034,.041,gem));
          }
        }
        return mix(surface,vec3(1.,.88,.66),bars*(1.-smoothstep(.319,.339,abs(p.y))));
      }
      void main() {
        float slot = floor(vTile.z+.5);
        vec2 tile = vec2(mod(slot,4.),3.-floor(slot/4.));
        vec3 dx=dFdx(vWorld),dy=dFdy(vWorld);
        vec3 n = normalize(cross(dx,dy));
        vec2 mapping = abs(n.y) > .966 && slot < 16. ? vLocal.xz/5.3 : vTile.xy;
        vec2 uv = (tile + .046875 + .90625*fract(mapping))*.25;
        vec4 texel = textureGrad(stonework,uv,dFdx(mapping)*.2265625,dFdy(mapping)*.2265625);
        vec3 albedo = pow(texel.rgb,vec3(2.2));
        vec3 eye = normalize(cameraPosition-vWorld);
        float d = length(vWorld-cameraPosition);
        // Use the mortar and slate in the original atlas for fine relief.
        // Stop perturbing normals once individual courses can't be resolved.
        float relief = min(texel.g,.68)*.065*(1.-smoothstep(24.,92.,d));
        vec3 tx = cross(dy,n), ty = cross(n,dx);
        vec3 slope = tx*dFdx(relief)+ty*dFdy(relief);
        float shadow = shadowAt(vLocal,n);
        if(slot < 16.) n=normalize(n-slope/max(.00002,dot(dx,tx)));
        float sunAmount = max(0.,dot(n,sun))*(1.-.94*shadow);
        vec3 skylight = vec3(.32,.418,.62)*(.80+.53*n.y)*(1.-.32*shadow);
        float gain = vTile.w;
        vec2 wall = vLocal.xz*.047 + vLocal.y*vec2(.011,.019);
        float rain = texture2D(wear,wall).r;
        float wet = .60 + .53*smoothstep(.15,.81,rain);
        float ledge = min(abs(vLocal.y+12.18), abs(vLocal.y+26.55));
        float ao = (.68+.32*smoothstep(0.,1.6,ledge)) * (.56+.44*smoothstep(2.8,9.72,length(vLocal.xz)));
        if(isFort){
          float base = 1.-smoothstep(0.,3.,max(0.,vLocal.y));
          float farEdge = min(21.-abs(vLocal.x),min(24.-vLocal.z,7.+vLocal.z));
          float stepEdge = max(abs(mod(vLocal.x+7.,14.)-7.)-2.55,-vLocal.z-7.);
          float open = smoothstep(.0,2.3,min(farEdge,max(stepEdge,3.1+vLocal.z)));
          ao = 1.-.44*base*(1.-open);
          // Dark damp courses below the limbs of the pitched roofs.
          if(slot < 5. || slot==8.) albedo*=mix(vec3(.68,.73,.60),vec3(1.12,1.03,.95),wet-.40*base);
        }
        if(slot==5.) albedo*=vec3(.63,.72,.97);
        vec3 lit = (skylight + vec3(1.43,1.04,.63)*sunAmount) * gain*wet*ao;
        float lamp = slot==12. && !isFort ? .37 : smoothstep(.92,1.09,gain);
        vec3 flame = vec3(.63,.178,.025)*lamp*(1.-texel.a);
        if (slot >= 16.) {
          albedo = cloth(vTile.xy,slot);
          lit = (skylight + vec3(.43,.19,.068) + vec3(.79,.59,.46)*sunAmount)*wet;
          flame = vec3(0.);
        }
        vec3 color = albedo*lit;
        if (slot==5. || slot==10. || slot==13.) {
          float sheen = pow(max(0.,dot(n,normalize(eye+sun))),22.);
          color += vec3(.051,.065,.095)*pow(1.-max(0.,dot(eye,n)),2.) + vec3(.25,.139,.054)*sheen*(1.-shadow);
          if (slot==10.) color+=vec3(.071,.038,.012)*(1.-.71*shadow);
        }
        float range = length(vWorld - flash.xyz);
        color += vec3(.76,1.5,3.64)*flash.w*max(0.,1.-range*.018);
        float haze = .11*smoothstep(160.,680.,d);
        vec3 stone = mix(aerialPerspective(color,vWorld),vec3(.125,.174,.23),haze);
        gl_FragColor = vec4(stone + flame*exp(-.0038*d),1.);
        ${finish}
      }`
  });
}

const radial = (a: number, r: number, y: number, side = 0): XYZ =>
  [r * Math.sin(a) + side * Math.cos(a), y, r * Math.cos(a) - side * Math.sin(a)];

export type Section = { start: number; stop: number; center: T.Vector3; bed: number; loose: boolean };

export class Lodge {
  private positions: number[] = [];
  private tiles: number[] = [];
  private faces: number[] = [];
  private interior: number[] = [];
  inside = false;
  private start = 0;
  readonly parts: Section[] = [];

  // Sections are contiguous vertex ranges in a single draw. A buttress or a
  // strip of tracery stays intact when its neighbours break away.
  cut(bed = 0.3, loose = false) {
    const end = this.positions.length;
    if (end === this.start) return;
    const center = V();
    for (let j = this.start; j < end; j += 3) {
      center.x += this.positions[j];
      center.y += this.positions[j + 1];
      center.z += this.positions[j + 2];
    }
    center.multiplyScalar(3 / (end - this.start));
    this.parts.push({ start: this.start, stop: end, center, bed, loose });
    this.start = end;
  }

  // Footings and the steel floor remain fastened to the cliff.
  foundation() {
    this.start = this.positions.length;
  }

  face(a: XYZ, b: XYZ, c: XYZ, d: XYZ, slot: number, gain = 1, u = 1, v = 1, x = 0, y = 0) {
    const k = this.positions.length / 3;
    this.positions.push(...a, ...b, ...c, ...d);
    this.tiles.push(x, y, slot, gain, x + u, y, slot, gain, x + u, y + v, slot, gain, x, y + v, slot, gain);
    const indices = this.inside ? this.interior : this.faces;
    indices.push(k, k + 1, k + 2);
    if (d[0] !== c[0] || d[1] !== c[1] || d[2] !== c[2]) indices.push(k, k + 2, k + 3);
  }

  block(a: number, r: number, y: number, w: number, h: number, depth: number, slot: number,
    gain = 1, shift = 0) {
    const front = r + depth / 2, back = r - depth / 2;
    const left = shift - w / 2, right = shift + w / 2;
    const ll = radial(a, front, y, left), lr = radial(a, front, y, right);
    const rl = radial(a, back, y, left), rr = radial(a, back, y, right);
    const hl = radial(a, front, y + h, left), hr = radial(a, front, y + h, right);
    const kl = radial(a, back, y + h, left), kr = radial(a, back, y + h, right);
    const panel = slot >= 16 || slot === rose || slot === gate || slot === lancet || slot === arrow || slot === light;
    const v = panel ? 1 : Math.max(0.12, h / 6);
    const u = panel ? 1 : Math.max(0.12, w / 6);
    const edge = panel ? ashlar : slot;
    this.face(ll, lr, hr, hl, slot, gain, u, v);
    const detail = this.inside;
    this.inside ||= y < -10;
    this.face(rr, rl, kl, kr, edge, gain * 0.85, u, v);
    this.inside = detail;
    this.face(lr, rr, kr, hr, edge, gain * 0.81, depth / 4, v);
    this.face(rl, ll, hl, kl, edge, gain * 0.81, depth / 4, v);
    this.face(hl, hr, kr, kl, edge, gain, u, depth / 4);
    this.inside = true;
    this.face(rl, rr, lr, ll, edge, gain * 0.38, u, depth / 4);
    this.inside = detail;
  }

  drum(x: number, z: number, n: number, y: number, height: number, r: number, top: number, slot: number,
    gain = 1, turn = 0, joint = 0) {
    if (joint) this.cut(1.47);
    const side = (i: number, radius: number, h: number): XYZ => {
      const a = turn + TAU * i / n;
      return [x + Math.sin(a) * radius, h, z + Math.cos(a) * radius];
    };
    for (let i = 0; i < n; i++) {
      const ll = side(i, r, y), lr = side(i + 1, r, y);
      const hl = side(i, top, y + height), hr = side(i + 1, top, y + height);
      const uv = slot === arrow || slot === opening ? 1 : Math.max(0.11, height / 5);
      this.face(ll, lr, hr, hl, slot, gain * (0.94 + 0.06 * Math.sin(i)), 1, uv);
      this.inside = y < -8;
      if (top) this.face(hl, hr, [x, y + height, z], [x, y + height, z], slot, gain * 0.9);
      this.inside = true;
      const low: XYZ = [x, y, z], high: XYZ = [x, y + height, z];
      if (r) this.face(lr, ll, low, low, joint ? vault : slot, joint ? 0.87 : gain * 0.45);
      // Capstones separate along their radial joints. Give the exposed
      // breaks a rough underside and a solid return face on either side.
      if (joint) {
        this.face(ll, hl, high, low, ashlar, 0.69);
        this.face(hr, lr, low, high, ashlar, 0.76);
        this.cut(joint);
      }
      this.inside = false;
    }
  }

  // Each course is made of solid wedge-shaped blocks with a narrower inner face.
  wedge(a: number, b: number, r: number, s: number, y: number, h: number, slot: number, gain = 1) {
    const ll = radial(a, r, y), lr = radial(b, r, y);
    const hl = radial(a, r, y + h), hr = radial(b, r, y + h);
    const rl = radial(a, s, y), rr = radial(b, s, y);
    const kl = radial(a, s, y + h), kr = radial(b, s, y + h);
    const tex = slot === ashlar || slot === pale;
    const ds = tex ? Math.max(0.095, (b - a) * r / 6) : 1;
    const dh = tex ? Math.max(0.08, h / 6) : 1;
    this.face(ll, lr, hr, hl, slot, gain, ds, dh);
    this.inside = y < -9.47;
    this.face(rr, rl, kl, kr, vault, gain * 0.57, ds, dh);
    this.inside = true;
    this.face(lr, rr, kr, hr, ashlar, gain * 0.51, ds, dh);
    this.face(rl, ll, hl, kl, ashlar, gain * 0.51, ds, dh);
    this.inside = false;
    this.face(hl, hr, kr, kl, pale, gain * 1.14, ds, 0.34);
    this.inside = true;
    this.face(rl, rr, lr, ll, vault, gain * 0.25, ds, 0.24);
    this.inside = false;
  }

  finish() {
    this.cut();
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.positions, 3));
    g.setAttribute('tile', new T.Float32BufferAttribute(this.tiles, 4));
    g.userData.exterior = this.faces.length;
    g.setIndex(this.faces.concat(this.interior));
    g.computeBoundingSphere();
    g.boundingSphere!.radius += 2;
    return { geometry: g, parts: this.parts };
  }
}

function pendant(keep: Lodge, axis: number, r: number, slot: number, low: number, mark: number) {
  const half = 1.72;
  keep.block(axis, r + 0.14, low + 9.25, 3.97, 0.17, 0.36, gilt);
  for (let i = 0; i < 12; i++) {
    const at = (j: number, y: number): XYZ => {
      const u = j / 12;
      const tip = (y ? 0 : 1.6) * Math.abs(2 * u - 1);
      return radial(axis, r + 0.28 + 0.116 * Math.cos(u * 23), low + tip + y * 9.33, half * (2 * u - 1));
    };
    keep.face(at(i, 0), at(i + 1, 0), at(i + 1, 1), at(i, 1), slot, 1.1 + mark * 0.1, 1 / 12, 1, i / 12);
  }
}

function pennon(keep: Lodge, y: number) {
  keep.drum(0, 0, 9, y - 5, 6.45, 0.158, 0.103, iron);
  keep.drum(0, 0, 9, y + 1.32, 0.52, 0.27, 0.33, gilt);
  keep.drum(0, 0, 9, y + 1.84, 1.7, 0.33, 0, gilt);
  const cols = 28, rows = 10;
  const at = (i: number, j: number): XYZ => {
    const u = i / cols, v = j / rows;
    const bite = Math.min(v, 1 - v) * 4.55 * u ** 6;
    return [12.3 * u - bite, y - 5.52 + v * 6.52, -u * 1.67];
  };
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    keep.face(at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1), swallowtail,
      1.1, 1 / cols, 1 / rows, i / cols, j / rows);
  }
  keep.cut();
}

function turret(keep: Lodge, a: number, n: number, y: number, tall: boolean, spire: boolean) {
  const [x, , z] = radial(a, 10.25, 0);
  const base = y - 8.9;
  keep.drum(x, z, n, base - 3, 3.1, 0.74, 2.28, vault);
  keep.drum(x, z, n, base, 1.06, 2.5, 2.24, pale);
  keep.drum(x, z, n, base + 1, 3.2, 2.2, 2.15, arrow);
  keep.drum(x, z, n, base + 4.2, 0.49, 2.19, 2.44, pale);
  keep.cut(1.54);
  keep.drum(x, z, n, base + 4.69, 3.54, 2.25, 2.25, arrow, 1.08);
  keep.drum(x, z, n, y - 0.76, 0.74, 2.2, 2.73, pale);
  keep.drum(x, z, n, y - 0.02, 0.32, 2.8, 2.8, shadow, 0.62, 0, spire ? 0.26 : 0);
  if (tall) {
    keep.cut(1.47);
    keep.drum(x, z, n, y + 0.3, 2.1, 2.82, 1.48, slate, 1, 0, spire ? 0.81 : 0);
    keep.drum(x, z, n, y + 2.4, 5.2, 1.55, 0.08, slate);
    keep.drum(x, z, n, y + 1.3, 0.17, 2.34, 2.27, gilt, 1, 0, spire ? 0.2 : 0);
    keep.drum(x, z, 6, y + 7.25, 0.87, 0.23, 0.17, gilt);
    keep.drum(x, z, 6, y + 8.12, 1.6, 0.17, 0, gilt);
  } else {
    keep.drum(x, z, n, y + 0.29, 0.65, 2.73, 2.7, pale);
    for (let i = 0; i < n; i++) {
      const f = TAU * i / n;
      const u = x + Math.sin(f) * 2.21, v = z + Math.cos(f) * 2.21;
      keep.block(f, u * Math.sin(f) + v * Math.cos(f), y + 0.91, 1.1, 1.05, 0.81, ashlar,
        0.84, u * Math.cos(f) - v * Math.sin(f));
    }
  }
  keep.cut(1.95);
}

function gallery(keep: Lodge, n: number, spire: boolean, seed: number) {
  const rand = random(61 + seed);
  const slice = TAU / n;
  for (let i = 0; i < n; i++) {
    const a = slice * i, b = a + slice, mid = (a + b) * 0.5;
    keep.wedge(a, b, 9.62, 7.91, -26, 5.92, i % 3 ? arrow : light, 0.73 + rand() * 0.32);
    keep.wedge(a, b, 9.89, 7.86, -20.08, 0.58, pale);
    keep.block(a, 9.8, -26, 1.05, 6.46, 1.43, ashlar, 1.05);
    keep.cut(1.55);
    keep.wedge(a, b, 9.62, 7.92, -19.5, 6.95, i % 4 === 1 ? gate : lancet, 0.83 + rand() * 0.32);
    keep.block(a, 9.76, -19.54, 0.73, 7.14, 1.17, pale, 0.95);
    keep.wedge(a, b, 10.09, 7.82, -12.55, 0.58, ashlar);
    keep.block(a, 9.88, -12.92, 1.18, 0.66, 1.92, pale);
    if (i % (n === 16 ? 4 : 3) === 1) {
      const axis = n === 16 ? b : mid;
      pendant(keep, axis, n === 16 ? 10.53 : 9.87, spire ? blue : standard, -22.26, spire ? 0 : seed);
    }
    keep.cut(1.52);
    keep.wedge(a, b, 10.58, 8.66, -11.97, 1.94, vault);
    keep.wedge(a, b, 10.91, 8.5, -10.03, 0.56, pale);
    for (const u of [-0.27, 0, 0.27]) keep.block(mid + slice * u, 10.09, -11.89, 0.52, 1.79, 1.93, pale);
    keep.cut(0.87);
    if (!spire) {
      keep.wedge(a, b, 10.76, 9.56, -9.47, 1.65, ashlar);
      keep.wedge(a, b, 10.84, 9.44, -7.82, 0.26, pale);
      for (const u of [-0.26, 0.26]) {
        const x = mid + slice * u;
        keep.block(x, 10.24, -7.57, 1.05, 1.22, 1.19, ashlar);
        keep.block(x, 10.24, -6.35, 1.22, 0.2, 1.28, pale);
      }
      keep.cut(0.63);
      keep.wedge(a, b, 9.62, 0.02, -10.87, 1.41, vault);
      keep.cut(0.24);
    } else {
      keep.wedge(a, b, 10.07, 8.56, -9.47, 5.38, i % 3 ? arrow : rose, 1.05);
      keep.block(a, 10.02, -9.5, 0.73, 5.4, 0.94, pale);
      keep.wedge(a, b, 10.52, 8.51, -4.09, 0.73, pale);
      keep.cut(1.21);
    }
  }
}

function shrine(keep: Lodge, spire: boolean) {
  if (spire) {
    // Slate cap and lantern distinguish the lightning target from the three stores.
    for (let i = 0; i < 24; i++) {
      const a = TAU * i / 24, b = TAU * (i + 1) / 24;
      for (let j = 0; j < 2; j++) {
        const r = 10.66 - j * 3.23, y = -3.36 + j * 1.74;
        const tile = (f: number, h: number) => radial(f, r - 3.23 * h, y + 1.74 * h);
        keep.face(tile(a, 0), tile(b, 0), tile(b, 1), tile(a, 1), slate, 1.13, 0.5, 0.6);
        if (!(i % 2)) {
          keep.face(radial(a - 0.014, r, y + 0.055), radial(a + 0.014, r, y + 0.055),
            radial(a + 0.018, r - 3.23, y + 1.8), radial(a - 0.018, r - 3.23, y + 1.8), gilt);
        }
        keep.cut(0.72);
      }
    }
    keep.drum(0, 0, 12, -1.04, 1.37, 4.16, 4.4, gilt, 1, 0, 0.66);
    keep.drum(0, 0, 12, 0.33, 0.35, 4.5, 4.5, pale, 1, 0, 0.29);
    keep.cut();
    return;
  }
  keep.drum(0, 0, 8, -9.48, 0.55, 3.7, 3.37, pale);
  keep.drum(0, 0, 8, -8.93, 3.45, 3.07, 3.07, opening);
  keep.drum(0, 0, 8, -5.55, 0.31, 3.4, 3.54, gilt);
  for (let i = 0; i < 8; i++) {
    const [x, , z] = radial(i * PI / 4, 3.08, 0);
    keep.drum(x, z, 6, -8.98, 3.55, 0.17, 0.17, pale);
  }
  keep.cut(1.53);
  keep.drum(0, 0, 8, -5.24, 1.63, 3.77, 1.94, slate);
  keep.drum(0, 0, 8, -3.61, 3.72, 2.09, 0.09, slate);
  keep.drum(0, 0, 8, -0.58, 1.38, 0.48, 0.25, gilt);
  keep.drum(0, 0, 8, 0.42, 7.68, 0.19, 0.16, iron);
  keep.cut();
  pennon(keep, 12.6);
}

export function masonry(index: number, depth: number, spire: boolean) {
  const keep = new Lodge();
  const count = spire ? 6 : [4, 5, 6][index % 3];
  const n = count * (count === 4 ? 4 : 3);
  keep.drum(0, 0, n, -depth - 8, 14, 13.58, 12.75, vault, 0.66);
  keep.drum(0, 0, n, -depth + 5.99, 1.57, 12.97, 12.09, pale);
  keep.drum(0, 0, n, -depth + 7.56, depth - 33.86, 11.72, 9.94, ashlar, 0.81);
  keep.drum(0, 0, n, -26.38, 0.38, 10.37, 10.37, vault);
  const floors = Math.max(1, Math.round((depth - 33.86) / 7.7));
  for (let i = 0; i < n; i++) {
    const a = i * TAU / n, mid = a + PI / n;
    const h = depth - 34;
    keep.block(a, 11, -depth + 7.1, 1.44, h + 0.91, 1.69, vault, 0.89);
    keep.block(a, 11.16, -27.7, 1.56, 1.33, 1.78, pale);
    for (let j = 0; j < floors; j++) {
      const v = (j + 0.5) / floors;
      const r = (11.72 - v * 1.78) * Math.cos(PI / n);
      const y = -depth + 7.55 + j * h / floors;
      keep.block(mid, r - 0.26, y, 3.18, h / floors, 0.56 + 1.8 / floors,
        j === 0 && i % 4 === 2 ? gate : (i + j) % 2 ? arrow : light, 0.81);
    }
  }
  keep.foundation();
  gallery(keep, n, spire, index);
  for (let j = 0; j < count; j++) {
    const tall = spire || j % 2 === 0 || (count === 5 && j === 3);
    turret(keep, TAU * j / count, 8, spire ? -8.74 : -6.92, tall, spire);
  }
  shrine(keep, spire);
  if (spire) {
    // Individual stones inside the walls take the initial force of the strike.
    keep.inside = true;
    const rand = random(458);
    for (let i = 0; i < 174; i++) {
      const size = 0.29 + 1.13 * rand() ** 2;
      keep.block(i * 2.4, 6.85 + rand(), -17 + rand() * 12, size, size * 0.78, size * 0.9,
        i % 2 ? pale : ashlar, 0.7 + rand() * 0.6);
      keep.cut(size * 0.37, true);
    }
  }
  return keep.finish();
}
