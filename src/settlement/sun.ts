import * as T from 'three';

import type { Point } from '../sim/course';
import { carts, houses, sites, streetlights, town } from '../sim/town';

// Static shadows for the low sun. Project the masonry once instead of adding
// another shadow pass to every airborne frame. The three axes below match the
// world sun and its orthogonal image plane in the fragment shader.
export function sunDepth(districts: T.Mesh[]) {
  const n = 960, map = new Float32Array(n*n).fill(-1000);
  for (const mesh of districts) {
    const g = mesh.geometry, src = g.getAttribute('position'), index = g.index!.array;
    const shadow = new Float32Array(src.count*3);
    for (let i = 0; i < src.count; i++) {
      const x = src.getX(i)-124, y = src.getY(i), z = src.getZ(i)+203;
      shadow[3*i] = 480 + 3*(.579*x+.815*z);
      shadow[3*i+1] = 228 + 3*(.198*x-.97*y-.141*z);
      shadow[3*i+2] = .79*x+.242*y-.561*z;
    }
    for (let k = 0; k < index.length; k+=3) {
      const a = 3*index[k], b = 3*index[k+1], c = 3*index[k+2];
      const ax = shadow[a], ay = shadow[a+1], az = shadow[a+2];
      const bx = shadow[b]-ax, by = shadow[b+1]-ay, bz = shadow[b+2]-az;
      const cx = shadow[c]-ax, cy = shadow[c+1]-ay, cz = shadow[c+2]-az;
      const det = bx*cy - cx*by;
      if (Math.abs(det) < .001) continue;
      const x0 = Math.max(0,Math.ceil(ax+Math.min(0,bx,cx)));
      const x1 = Math.min(n-1,Math.floor(ax+Math.max(0,bx,cx)));
      const y0 = Math.max(0,Math.ceil(ay+Math.min(0,by,cy)));
      const y1 = Math.min(n-1,Math.floor(ay+Math.max(0,by,cy)));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const u = ((x-ax)*cy - (y-ay)*cx)/det;
        const v = ((y-ay)*bx - (x-ax)*by)/det;
        if (u < 0 || v < 0 || u+v > 1) continue;
        const i = y*n+x;
        map[i] = Math.max(map[i],az+bz*u+cz*v);
      }
    }
  }
  const texture = new T.DataTexture(map,n,n,T.RedFormat,T.FloatType);
  texture.needsUpdate = true;
  return texture;
}

// One lookup gives the street occlusion, falloff and horizontal direction
// to the brightest lantern. The two direction channels preserve the angle
// of the specular reflection when a rider banks over the wet cobbles.
export function streetLight(lamps: Point[]) {
  const map = new Uint8Array(320*192*4);
  const at = (x: number,z: number) => (x+44 + 320*(z+304))*4;
  for (const h of [...houses,...sites.map(p=>({...p,width:14,depth:14,yaw:0}))]) {
    const c = Math.cos(h.yaw), s = Math.sin(h.yaw);
    for (let z = -14; z <= 14; z++) for (let x = -14; x <= 14; x++) {
      const dx = Math.max(0,Math.abs(c*x-s*z)-h.width*.5);
      const dz = Math.max(0,Math.abs(s*x+c*z)-h.depth*.5);
      const i = at(h.x+x,h.z+z);
      map[i] = Math.max(map[i],255*Math.exp(-.13*(dx*dx+dz*dz)));
    }
  }
  for (const point of [...streetlights,...carts]) {
    const [x,z] = point, size = carts.includes(point) ? .37 : 1.21;
    for (let v = -3; v <= 3; v++) for (let u = -3; u <= 3; u++) {
      const i = at(Math.round(x)+u,Math.round(z)+v);
      map[i] = Math.max(map[i],221*Math.exp(-size*(u*u+v*v)));
    }
  }
  for (const p of lamps) {
    const height = p.y-town.y;
    for (let z = Math.ceil(p.z-12); z <= p.z+12; z++) for (let x = Math.ceil(p.x-12); x <= p.x+12; x++) {
      const i = at(x,z);
      const dx = p.x-x, dz = p.z-z;
      const power = 255*Math.exp(-.043*(dx*dx+dz*dz)) * Math.min(1,5.6/height);
      if (power <= map[i+1]) continue;
      map[i+1] = power;
      map[i+2] = 127.5+dx*10;
      map[i+3] = 127.5+dz*10;
    }
  }
  const texture = new T.DataTexture(map,320,192);
  texture.minFilter = texture.magFilter = T.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}
