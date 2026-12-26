import * as T from 'three';

import type { Point } from '../sim/course';
import { houses, sites } from '../sim/town';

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

// Contact darkening under the eaves and pools of lamplight on the street.
export function streetLight(lamps: Point[]) {
  const map = new Uint8Array(320*192*2);
  for (const h of [...houses,...sites.map(p=>({...p,width:14,depth:14,yaw:0}))]) {
    const c = Math.cos(h.yaw), s = Math.sin(h.yaw);
    for (let z = -14; z <= 14; z++) for (let x = -14; x <= 14; x++) {
      const dx = Math.max(0,Math.abs(c*x-s*z)-h.width*.5);
      const dz = Math.max(0,Math.abs(s*x+c*z)-h.depth*.5);
      const i = (h.x+x+44 + 320*(h.z+z+304))*2;
      map[i] = Math.max(map[i],255*Math.exp(-.13*(dx*dx+dz*dz)));
    }
  }
  for (const p of lamps) {
    for (let z = -11; z <= 11; z++) for (let x = -11; x <= 11; x++) {
      const i = (Math.round(p.x)+x+44 + 320*(Math.round(p.z)+z+304))*2+1;
      map[i] = Math.max(map[i],255*Math.exp(-.055*(x*x+z*z)));
    }
  }
  const texture = new T.DataTexture(map,320,192,T.RGFormat);
  texture.minFilter = texture.magFilter = T.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}
