import { DataTexture, FloatType, RedFormat, Vector3, Vector4, type BufferGeometry } from 'three';

import { sunlight } from '../world/light';

const across = new Vector3(-sunlight.z, 0, sunlight.x).normalize();
const up = new Vector3().crossVectors(across, sunlight);

// The light is almost grazing. Project onto a plane normal to its direction
// so the crenels, deep window reveals and narrow eaves remain distinct.
export function masonryLight(g: BufferGeometry, size: number) {
  const vertices = g.getAttribute('position'), tile = g.getAttribute('tile');
  const points = new Float32Array(vertices.count * 3);
  const p = new Vector3();
  let left = Infinity, right = -Infinity, top = -Infinity, bottom = Infinity;
  for (let i = 0; i < vertices.count; i++) {
    p.fromBufferAttribute(vertices, i);
    const x = p.dot(across), y = p.dot(up);
    points[3*i] = x;
    points[3*i+1] = y;
    points[3*i+2] = p.dot(sunlight);
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.max(top, y);
    bottom = Math.min(bottom, y);
  }
  const projection = new Vector4(left-1, bottom-1, 1/(right-left+2), 1/(top-bottom+2));
  for (let i = 0; i < points.length; i += 3) {
    points[i] = (points[i]-projection.x)*projection.z*size-.5;
    points[i+1] = (points[i+1]-projection.y)*projection.w*size-.5;
  }
  const depth = new Float32Array(size * size).fill(-1e4);
  const idx = g.index!.array;
  for (let i = 0; i < idx.length; i += 3) {
    // Moving cloth must never leave a fixed silhouette on the masonry.
    if (tile && tile.getZ(idx[i]) >= 16) continue;
    const a = 3 * idx[i], b = 3 * idx[i+1], c = 3 * idx[i+2];
    const ax = points[a], ay = points[a+1], az = points[a+2];
    const ux = points[b]-ax, uy = points[b+1]-ay, uz = points[b+2]-az;
    const vx = points[c]-ax, vy = points[c+1]-ay, vz = points[c+2]-az;
    const det = ux*vy - vx*uy;
    if (Math.abs(det) < .0001) continue;
    const x0 = Math.max(0, Math.ceil(ax + Math.min(0, ux, vx)));
    const x1 = Math.min(size-1, Math.floor(ax + Math.max(0, ux, vx)));
    const y0 = Math.max(0, Math.ceil(ay + Math.min(0, uy, vy)));
    const y1 = Math.min(size-1, Math.floor(ay + Math.max(0, uy, vy)));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const u = ((x-ax)*vy-(y-ay)*vx)/det;
        const v = ((y-ay)*ux-(x-ax)*uy)/det;
        if (u < 0 || v < 0 || u+v > 1) continue;
        const cell = y * size + x;
        depth[cell] = Math.max(depth[cell], az+u*uz+v*vz);
      }
    }
  }
  const map = new DataTexture(depth, size, size, RedFormat, FloatType);
  map.name = 'Raking light on stone';
  map.needsUpdate = true;
  return { map, projection };
}

export const buildingShade = /* glsl */ `
  uniform sampler2D masonryDepth;
  uniform vec4 projectionRect;
  uniform float intact;

  float shadowAt(vec3 p,vec3 n) {
    if(intact<=.001) return 0.;
    vec3 axis=normalize(vec3(-sun.z,0.,sun.x));
    vec3 q=p+n*.16;
    vec2 uv=(vec2(dot(q,axis),dot(q,cross(axis,sun)))-projectionRect.xy)*projectionRect.zw;
    if(min(uv.x,uv.y)<0.||max(uv.x,uv.y)>1.) return 0.;
    vec2 grid=vec2(textureSize(masonryDepth,0));
    vec2 pos=uv*grid-.5;
    vec2 centre=floor(pos)+.5;
    float z=dot(q,sun)+.069;
    vec2 base=fract(pos);
    float shade=0.;
    for(int i=0;i<4;i++){
      vec2 d=vec2(i%2,i/2);
      float front=texture2D(masonryDepth,(centre+d)/grid).r;
      vec2 w=mix(1.-base,base,d);
      shade+=smoothstep(.025,.39,front-z)*w.x*w.y;
    }
    return shade*intact*(1.-.57*night);
  }
`;
