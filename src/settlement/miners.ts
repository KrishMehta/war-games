import * as T from 'three';

import { TAU } from '../sim/course';
import { atmosphere, finish } from '../world/atmosphere';

const torso = 0,
  thigh = 1,
  shin = 2,
  shoe = 3,
  sleeve = 4,
  cuff = 5,
  staff = 6,
  mantle = 7;
const cloth = 0,
  wool = 1,
  leather = 2,
  linen = 3,
  skin = 4,
  cap = 5,
  brass = 6,
  trousers = 7;
type Ring = [height: number, forward: number, width: number, depth: number];

// Clothing and boots follow the same pivots as the limbs. All three columns
// share this one model, with a shorter index list for wide shots.
export function figure() {
  const coords: number[] = [],
    materials: number[] = [],
    indices: number[] = [],
    wide: number[] = [];
  function section(joint: number, material: number, x: number, sides: number, rings: Ring[]) {
    const start = coords.length / 3;
    for (let j = 0; j < rings.length; j++) {
      const [y, z, rx, rz] = rings[j];
      for (let i = 0; i < sides; i++) {
        const a = (TAU * i) / sides;
        const folds = joint === mantle ? Math.sin(a * 4 + 0.4) * 0.23 * (1 - j / rings.length) : 0;
        coords.push(x + rx * Math.sin(a), y + folds * 0.22, z + rz * (Math.cos(a) + folds));
        materials.push(joint, material);
        if (!j) continue;
        const k = start + j * sides + i,
          m = start + j * sides + ((i + 1) % sides);
        indices.push(k - sides, m - sides, k, m - sides, m, k);
      }
    }
    const end = start + sides * (rings.length - 1);
    // Keep the same anchors on a high pass. At that scale the sleeves
    // and boots are narrower than a pixel and can share a triangular hull.
    const outer = joint === torso
      ? material === cloth || material === cap || (material === skin && sides === 10)
      : joint !== cuff || material !== leather;
    if (outer)
      for (let i = 0; i < sides; i += 2) {
        const j = (i + 2) % sides;
        wide.push(start + i, start + j, end + i, start + j, end + j, end + i);
      }
    for (let i = 1; i < sides - 1; i++) {
      if (joint === shoe || joint === mantle || joint === cuff || (joint === torso && material === cloth))
        indices.push(start, start + i + 1, start + i);
      if (material === cap || joint === staff || joint === sleeve || (joint === torso && material === wool))
        indices.push(end, end + i, end + i + 1);
    }
    if (material === cap) wide.push(end, end + 2, end + 4, end, end + 4, end + 6);
  }
  section(torso, cloth, 0, 8, [
    [0.69, -0.019, 0.226, 0.173],
    [1.052, 0.017, 0.164, 0.129],
    [1.34, 0.119, 0.237, 0.154],
    [1.443, 0.147, 0.109, 0.104]
  ]);
  section(torso, skin, 0, 10, [
    [1.486, 0.232, 0.063, 0.072],
    [1.569, 0.212, 0.099, 0.119],
    [1.662, 0.198, 0.104, 0.127],
    [1.727, 0.194, 0.083, 0.1]
  ]);
  section(torso, cap, 0, 8, [
    [1.457, 0.119, 0.116, 0.111],
    [1.604, 0.168, 0.136, 0.123],
    [1.677, 0.2, 0.137, 0.163],
    [1.759, 0.193, 0.076, 0.091]
  ]);
  for (const s of [-1, 1]) {
    section(thigh, trousers, s * 0.098, 6, [
      [0.412, 0, 0.076, 0.078],
      [0.682, 0, 0.104, 0.115],
      [0.874, 0, 0.098, 0.102]
    ]);
    section(shin, leather, s * 0.098, 6, [
      [0.071, 0, 0.065, 0.068],
      [0.287, 0, 0.083, 0.087],
      [0.485, 0, 0.081, 0.078]
    ]);
    section(sleeve, cloth, s * 0.222, 6, [
      [1.018, 0.128, 0.07, 0.071],
      [1.287, 0.128, 0.083, 0.105],
      [1.398, 0.128, 0.059, 0.077]
    ]);
  }
  section(torso, skin, 0, 5, [
    [1.567, 0.33, 0.019, 0.018],
    [1.587, 0.34, 0.017, 0.022],
    [1.626, 0.316, 0.012, 0.012]
  ]);
  section(torso, wool, 0, 9, [
    [1.453, 0.191, 0.142, 0.152],
    [1.51, 0.197, 0.131, 0.14],
    [1.533, 0.224, 0.101, 0.105]
  ]);
  section(torso, leather, 0, 8, [
    [0.957, 0.008, 0.186, 0.149],
    [1.026, 0.016, 0.18, 0.143]
  ]);
  section(torso, brass, 0, 5, [
    [0.967, 0.158, 0.039, 0.012],
    [1.014, 0.158, 0.039, 0.012]
  ]);
  section(torso, wool, 0, 10, [
    [1.318, 0.113, 0.258, 0.172],
    [1.412, 0.133, 0.203, 0.163],
    [1.506, 0.157, 0.121, 0.115]
  ]);
  section(mantle, wool, 0, 10, [
    [0.669, -0.274, 0.235, 0.052],
    [0.976, -0.174, 0.194, 0.055],
    [1.322, -0.029, 0.224, 0.077],
    [1.427, 0.091, 0.154, 0.067]
  ]);
  for (const s of [-1, 1]) {
    section(shoe, leather, s * 0.098, 6, [
      [0.014, 0.064, 0.084, 0.154],
      [0.074, 0.052, 0.083, 0.151],
      [0.135, -0.013, 0.065, 0.071]
    ]);
    section(cuff, linen, s * 0.235, 6, [
      [0.794, 0.128, 0.048, 0.051],
      [0.958, 0.128, 0.075, 0.073],
      [1.101, 0.128, 0.069, 0.068]
    ]);
    section(cuff, leather, s * 0.235, 6, [
      [0.801, 0.128, 0.057, 0.061],
      [0.928, 0.128, 0.075, 0.079]
    ]);
    section(cuff, skin, s * 0.235, 6, [
      [0.69, 0.128, 0.043, 0.036],
      [0.755, 0.128, 0.053, 0.062],
      [0.816, 0.128, 0.048, 0.042]
    ]);
  }
  section(staff, leather, 0.235, 6, [
    [1.097, 0.451, 0.024, 0.024],
    [2.041, 0.451, 0.032, 0.032]
  ]);
  section(staff, brass, 0.235, 6, [
    [1.943, 0.451, 0.044, 0.044],
    [2.081, 0.451, 0.078, 0.078]
  ]);
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(coords, 3));
  g.setAttribute('cut', new T.Float32BufferAttribute(materials, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  g.setIndex(indices.concat(wide));
  g.userData.wide = wide.length;
  g.userData.close = indices.length;
  return g;
}

export function garments(torches: T.Vector4[]) {
  return new T.ShaderMaterial({
    uniforms: { night: { value: 0.28 }, torches: { value: torches } },
    vertexShader: /* glsl */ `
      attribute vec2 cut;
      attribute vec4 gait;
      attribute vec3 hood;
      varying vec3 vWorld, vNormal, vColor, vLocal;
      flat varying vec3 vDetail;
      vec2 turn(vec2 arm, float angle) {
        float c=cos(angle), s=sin(angle);
        return mat2(c,-s,s,c)*arm;
      }
      void main() {
        float phase=gait.x, bob=gait.y, seed=gait.z, leader=gait.w;
        float swing=sin(phase*6.2831853), side=sign(position.x);
        vec3 p=position, n=normal;
        float part=cut.x, fabric=cut.y;
        if (part>=1. && part<=3.) {
          // The sole moves back exactly as fast as the road during stance.
          // The knee follows the intersection of the two equal leg bones.
          float u=fract(phase+step(0.,side)*.5);
          float flight=clamp((u-.35)/.65,0.,1.);
          float lift=sin(flight*3.141593);
          float z=.419-2.394*min(.35,u)+.838*smoothstep(0.,1.,flight);
          vec2 ankle=vec2(.109+.278*lift,z-.09*lift);
          vec2 hip=vec2(.858+bob,-.022);
          vec2 d=ankle-hip;
          float len=max(length(d),.1);
          vec2 knee=.5*(hip+ankle)+vec2(d.y,-d.x)*sqrt(max(0.,.201-.25*len*len))/len;
          if(part==3.) p.yz+=ankle-vec2(.109,0.);
          else {
            vec2 axis=part==1. ? hip-knee : knee-ankle;
            vec2 up=normalize(axis);
            mat2 rotate=mat2(up,vec2(-up.y,up.x));
            float y=part==1. ? (p.y-.447)/.411 : (p.y-.109)/.341;
            p.yz=(part==1.? knee:ankle)+rotate*vec2(y*length(axis),p.z);
            n.yz=rotate*n.yz;
          }
        } else if (part==4. || part==5.) {
          bool carrying=leader>.5 && side>0.;
          float reach=side*cos(phase*6.2831853+.22);
          float upper=carrying ? .58 : -.22+.86*reach;
          float lower=carrying ? 2.54 : 1.43+.88*reach;
          vec2 shoulder=vec2(1.35,.128);
          vec2 elbow=shoulder+turn(vec2(-.288,0.),upper);
          if (part==4.) p.yz=shoulder+turn(p.yz-shoulder,upper);
          else p.yz=elbow+turn(p.yz-vec2(1.062,.128),lower);
          n.yz=turn(n.yz,part==4.?upper:lower);
          p.y+=bob;
        } else {
          if(part==6. && leader<.5) p=vec3(0.,1.,0.);
          if(part==0. && p.y>1.447) {
            float glance=(seed-.5)*.43+.072*swing;
            p.xz=turn(p.xz-vec2(0.,.17),glance)+vec2(0.,.17);
            n.xz=turn(n.xz,glance);
          }
          if(part==7.) {
            float hem=max(0.,1.4-p.y);
            p.y+=hem*(.3*step(.46,seed)+.085*swing);
            p.z-=hem*(.177+.086*cos(phase*12.566));
            p.x+=hem*.108*swing;
          }
          p.y+=bob;
        }
        if(part!=6. && (part<1. || part>3.)) {
          float lean=smoothstep(.75,1.44,p.y);
          if(leader<.5) p.xz+=lean*vec2(.034*swing,.057*(.45+seed));
        }
        vec3 pigment=instanceColor;
        vec3 hide=mix(vec3(.038,.021,.014),vec3(.128,.067,.038),seed);
        if (fabric==1.) pigment=hood*(leader>.5 ? 1.03 : .87);
        if (fabric==2.) pigment=hide;
        if (fabric==3.) pigment=mix(instanceColor,vec3(.355,.274,.175),.47);
        if (fabric==4.) pigment=mix(vec3(.196,.077,.037),vec3(.756,.423,.246),fract(seed*7.51));
        if (fabric==5.) pigment=seed<.69 ? hide*.64 : hood*.47;
        if (fabric==6.) pigment=vec3(.74,.422,.127);
        if (fabric==7.) pigment=vec3(.028,.029,.036);
        vDetail=vec3(fabric,seed,part);
        vLocal=position;
        vNormal=normalize(mat3(instanceMatrix)*n);
        vColor=pigment*(.68+.22*p.y+.14*n.y);
        vWorld=(instanceMatrix*vec4(p,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(vWorld,1.);
      }
    `,
    fragmentShader: /* glsl */ `
      ${atmosphere}
      varying vec3 vWorld, vNormal, vColor, vLocal;
      flat varying vec3 vDetail;
      uniform vec4 torches[3];
      void main() {
        vec3 n=normalize(vNormal);
        vec3 color=vColor;
        float seed=vDetail.y;
        if(vDetail.x==4. && vLocal.y>1.4 && vLocal.z>.265) {
          vec2 d=vec2(abs(vLocal.x)-.045,vLocal.y-1.606);
          float orbit=1.-smoothstep(.014,.047,length(d*vec2(.87,1.13)));
          float brow=1.-smoothstep(.004,.012,length(vec2(d.x*.29,d.y-.017-d.x*.16)));
          float eye=1.-smoothstep(.006,.012,length(d*vec2(.57,1.62)));
          float mouth=1.-smoothstep(.003,.009,length(vec2(vLocal.x*.21,vLocal.y-1.541)));
          float beard=smoothstep(.018,.052,1.58-vLocal.y+abs(vLocal.x)*.56)*step(.49,seed);
          color*=1.-.42*orbit-.45*eye-.28*brow;
          color*=1.-.51*mouth-.421*beard;
          color*=mix(.43,1.,smoothstep(1.51,1.56,vLocal.y)*(1.-smoothstep(1.614,1.674,vLocal.y)));
          color+=vec3(.037,.016,.005)*step(.34,vLocal.z);
        } else if (vDetail.x<1.5) {
          float fold=sin(vLocal.x*66.+vLocal.y*3.+seed*7.);
          float hem=1.-smoothstep(.006,.016,abs(vLocal.y-.751));
          color*=.87+.12*fold+.08*sin(45.*vLocal.y+2.*fold);
          if(vDetail.z==7.) color=mix(color,vec3(.296,.182,.065),hem*.78);
        } else if(vDetail.x==5.) {
          color*=.71+.13*sin(vLocal.x*126.+vLocal.y*14.+seed*7.);
          color*=1.-.36*smoothstep(1.62,1.67,vLocal.y);
        }
        vec3 light=vec3(.44,.54,.68)*(.81+.35*n.y)+vec3(.79,.511,.283)*max(0.,dot(n,sun));
        float shade=smoothstep(11.,21.,vWorld.x);
        light*=.21+.79*shade;
        light+=vec3(.286,.145,.054)*shade*max(0.,n.y);
        for(int i=0;i<3;i++) {
          vec3 ray=torches[i].xyz-vWorld;
          float r2=dot(ray,ray);
          light+=vec3(5.35,2.36,.59)*torches[i].w*(.12+max(0.,dot(n,ray*inversesqrt(.01+r2))))/(.92+r2);
        }
        float rim=pow(clamp(1.-dot(n,normalize(cameraPosition-vWorld)),0.,1.),3.);
        color=color*light+vec3(.031,.046,.053)*rim*shade;
        gl_FragColor=vec4(aerialPerspective(color,vWorld),1.);
        ${finish}
      }
    `
  });
}
