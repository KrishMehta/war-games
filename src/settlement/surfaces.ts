import * as T from 'three';

import { random } from '../scene/kit';
import type { Stage } from '../scene/stage';
import { TAU } from '../sim/course';
import { atmosphere, finish } from '../world/atmosphere';

// The last four cells hold one large clock. Lanterns, shutters, shopfronts
// and the miners' mark share a second atlas with the clock face.
function shopfronts() {
  const panel = document.createElement('canvas');
  panel.width = panel.height = 1024;
  const c = panel.getContext('2d')!;
  const rand = random(479);
  const rect = (x: number, y: number, w: number, h: number, color: string) => {
    c.fillStyle = color;
    c.fillRect(x, y, w, h);
  };
  const beam = (x: number, y: number, a: number, b: number, w: number, color = '#4e3830') => {
    c.strokeStyle = color;
    c.lineWidth = w;
    c.beginPath();
    c.moveTo(x,y);
    c.lineTo(a,b);
    c.stroke();
  };
  const circle = (x: number, y: number, r: number, color: string) => {
    c.fillStyle = color;
    c.beginPath();
    c.arc(x,y,r,0,TAU);
    c.fill();
  };
  for (let i = 0; i < 10; i++) {
    c.save();
    c.translate(i%4*256, Math.floor(i/4)*256);
    rect(0,0,256,256,['#c7a983','#d6c3a8','#ad856f','#dfc8a2'][i%4]);
    for (let k = 0; k < 220; k++) {
      const a = rand()*256, b = rand()*256;
      beam(a,b,a+rand()*27,b+rand()*6,rand()*6,'#53322210');
    }
    for (const x of [0,244]) rect(x,0,12,256,'#44342a');
    for (const y of [0,232]) rect(0,y,256,24,'#3a271e');
    for (const x of [5,251]) {
      const dir = x < 100 ? 1 : -1;
      beam(x,14,x+dir*72,74,12);
      beam(x,236,x+dir*72,174,12);
      beam(x,41,x+dir*47,84,5);
    }
    if (i === 5) {
      rect(53,53,149,203,'#271f1b');
      for (let j = 0; j < 7; j++) rect(62+j*19,79,17,177,j%2 ? '#78553b' : '#715039');
      for (const y of [98,217]) rect(64,y,128,10,'#382722');
      rect(71,59,113,16,'#fac26c');
      circle(165,155,6,'#e7b261');
    } else if (i >= 8) {
      rect(0,0,256,256,i===8?'#163941':'#6a2d27');
      for (const a of [6,13]) {
        c.strokeStyle = '#e7b873';
        c.lineWidth = 3;
        c.strokeRect(a,a,256-2*a,256-2*a);
      }
      circle(128,123,86,'#d3a765');
      circle(128,123,80,'#2f2723');
      for (const dir of [-1,1]) {
        c.save();
        c.translate(128,124);
        c.rotate(dir*.77);
        beam(0,-43,0,72,11,'#f7d99c');
        c.strokeStyle = '#f7d99c';
        c.lineWidth = 12;
        c.beginPath();
        c.moveTo(-48,-29);
        c.quadraticCurveTo(0,-65,48,-29);
        c.stroke();
        c.restore();
      }
    } else {
      const w = i===7 ? 158 : 110, x = (256-w)/2;
      rect(x-11,43,w+22,147,'#33251d');
      rect(x-15,184,w+30,14,'#5a3921');
      for (let j = 0; j < 3; j++) for (let k = 0; k < 4; k++) {
        const lit = i%3 !== 1 && (j!==2 || i!==6);
        const color = lit ? ['#eba351','#ffbf59','#ffd987','#ffcf78'][k] : '#273135';
        rect(x+j*w/3,54+k*31,w/3-5,27,color);
      }
      if (w < 120) for (const x of [24,194]) {
        rect(x,57,38,122,i%2 ? '#5d4738' : '#556361');
        for (let k = 0; k < 7; k++) rect(x,64+k*16,38,3,'#38251f');
      }
    }
    c.restore();
  }
  c.save();
  c.translate(768,768);
  for (const [radius, color] of [[256,'#302021'],[245,'#bc863a'],[235,'#644222'],[230,'#f8d283'],
    [224,'#352821'],[218,'#f9e1b0'],[145,'#a4804c'],[142,'#efd699'],[122,'#674417'],[119,'#e4bd77']] as const) {
    circle(0,0,radius,color);
  }
  for (let i = 0; i < 60; i++) {
    c.rotate(TAU/60);
    beam(0,208,0,i%5 ? 200 : 194,i%5 ? 2 : 5,'#422918');
  }
  c.font = 'bold 47px Georgia, serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  for (const numeral of ['XII','I','II','III','IV','V','VI','VII','VIII','IX','X','XI']) {
    c.fillStyle = '#302227';
    c.fillText(numeral,0,-173);
    c.rotate(TAU/12);
  }
  for (let i = 0; i < 16; i++) {
    c.rotate(TAU/16);
    beam(0,-16,0,-111,3,'#af7f3c');
  }
  for (const [a, length, width] of [[-1.05,123,18],[.97,191,12]]) {
    c.save();
    c.rotate(a);
    beam(0,31,0,-length,width,'#231c22');
    circle(0,-length*.74,width*.93,'#211c24');
    c.restore();
  }
  circle(0,0,23,'#3b2923');
  circle(0,0,14,'#c59b52');
  c.restore();
  const texture = new T.CanvasTexture(panel);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

export function surfaces(stage: Stage) {
  const old = stage.world.castle.children[0] as T.Mesh<T.BufferGeometry,T.ShaderMaterial>;
  const m = stage.kit.mat;
  return new T.ShaderMaterial({
    side: T.DoubleSide,
    uniforms: {
      weatherTime: { value: 0 }, night: stage.world.night, stonework: old.material.uniforms.stonework,
      timber: { value: m.timber.map }, grain: { value: m.strata.map },
      paving: { value: m.cobble.map }, paint: { value: shopfronts() }, flow: { value: stage.world.flow },
      sunMap: { value: null }, streetMap: { value: null },
      fires: { value: Array.from({ length: 6 }, () => new T.Vector4(0,0,0,0)) }
    },
    vertexShader: /* glsl */ `
      attribute vec3 tile, tint;
      varying vec3 vWorld, vTile, vTint;
      void main() {
        vWorld = (modelMatrix*vec4(position,1.)).xyz;
        vTile = tile;
        vTint = tint;
        gl_Position = projectionMatrix*viewMatrix*vec4(vWorld,1.);
      }`,
    fragmentShader: /* glsl */ `
      ${atmosphere}
      uniform sampler2D stonework, timber, grain, paving, paint, flow;
      uniform vec4 fires[6];
      uniform sampler2D sunMap, streetMap;
      varying vec3 vWorld, vTile, vTint;
      float sunlit(vec3 normal) {
        vec3 q = vWorld-vec3(124.,-72.,-203.)+normal*.31;
        vec2 pos=vec2(480.,228.)+3.*vec2(.579*q.x+.815*q.z,.198*q.x-.97*q.y-.141*q.z);
        if (any(lessThan(pos,vec2(0.))) || any(greaterThan(pos,vec2(958.)))) return 1.;
        float depth=dot(q,vec3(.79,.242,-.561));
        ivec2 p=ivec2(pos);
        vec4 d=vec4(texelFetch(sunMap,p,0).r,texelFetch(sunMap,p+ivec2(1,0),0).r,
          texelFetch(sunMap,p+ivec2(0,1),0).r,texelFetch(sunMap,p+ivec2(1,1),0).r);
        vec4 lit=1.-smoothstep(vec4(.51),vec4(1.04),d-depth);
        vec2 w=fract(pos);
        return mix(mix(lit.x,lit.y,w.x),mix(lit.z,lit.w,w.x),w.y);
      }
      void main() {
        float slot = floor(vTile.z+.5);
        vec2 uv = vTile.xy;
        vec2 dx = dFdx(uv), dy = dFdy(uv);
        vec3 n = normalize(cross(dFdx(vWorld),dFdy(vWorld)));
        vec3 eye = normalize(cameraPosition-vWorld);
        float lit=sunlit(n);
        vec3 air = vec3(.43,.56,.78)*(.81+.51*n.y)*(.79+.21*lit)
          + vec3(1.81,1.14,.61)*max(0.,dot(sun,n))*lit;
        vec3 base = vec3(1.);
        vec3 ember = vec3(0.);
        float age = texture2D(flow,vWorld.xz*.053+vWorld.y*.012).r;
        float flicker = .91+.067*sin(6.41*weatherTime + vWorld.x*.69+vWorld.z*.55);
        if (slot < 16. || slot == 19. || slot == 23.) {
          float k = slot>=19. ? 5. : slot;
          vec2 cell = vec2(mod(k,4.),3.-floor(k/4.));
          vec2 p = (cell+.046875+.90625*fract(uv))*.25;
          vec4 stone = textureGrad(stonework,p,dx*.2265625,dy*.2265625);
          base = pow(stone.rgb,vec3(2.2));
          ember = vec3(1.32,.44,.089)*(1.-stone.a)*flicker;
          if (slot==23.) base*=vec3(3.35,1.21,.74)*(1.06+age*.52);
          if (slot==19.) base*=vec3(.95,1.17,.91)*(.92+age*.49);
          if (slot==5. || slot==19. || slot==10.) {
            base+=vec3(.099,.106,.114)*pow(max(0.,1.-dot(eye,n)),3.);
            ember+=vec3(.055,.038,.016)*lit*pow(max(0.,dot(n,normalize(eye+sun))),19.);
          }
        } else if (slot==16.) {
          base=texture2D(timber,uv).rgb*.94;
        } else if (slot==17. || slot==22.) {
          base=texture2D(paving,vWorld.xz*.16).rgb*(slot==22.? .41 : .81);
        } else if (slot==18.) {
          vec3 p = vWorld*.073+.093*sin(vWorld.yzx*.34+vWorld.zxy*.22);
          vec3 w=n*n;
          base=texture2D(grain,p.zy).rgb*w.x+texture2D(grain,p.zx).rgb*w.y+texture2D(grain,p.xy).rgb*w.z;
          base=mix(base,vec3(dot(base,vec3(.27,.62,.11))),.42)*vec3(1.52,1.83,2.29);
        } else if (slot==20.) {
          ember=vec3(3.1,1.18,.213)*flicker;
          base=vec3(.04);
        } else if (slot==35.) {
          base=vec3(.59+.36*age);
        } else if (slot==21.) {
          base=vec3(.73+.14*step(.5,fract(uv.x*5.)));
        } else {
          float k=slot-24.;
          float room=fract(dot(floor(uv),vec2(.6161,.3352))+vTint.r*1.02+slot*.355);
          if (k<5.) k=mod(k+floor(5.*room),5.);
          float size=slot==34. ? 2. : 1.;
          vec2 origin=vec2(mod(k,4.),4.-floor(k/4.)-size);
          vec2 p=(origin+size*(.014+.972*fract(uv)))*.25;
          base=textureGrad(paint,p,dx*size*.243,dy*size*.243).rgb;
          if (slot==34.) {
            if (length(uv-.5)>.499) discard;
            ember=base*vec3(.79,.55,.22);
          } else if (slot<32.) {
            float windowLight=smoothstep(.72,.87,base.r)*(1.-smoothstep(.196,.44,base.b));
            base=mix(base,vec3(.045,.041,.039),windowLight);
            ember=vec3(1.34,.431,.084)*windowLight*flicker*smoothstep(.13,.54,room);
          }
        }
        // Local firelight affects the eaves facing each blaze. The six
        // positions come from the same roof trusses as the particle emitters.
        for (int i=0;i<6;i++) {
          vec3 ray=fires[i].xyz-vWorld;
          float d2=dot(ray,ray);
          float heat=fires[i].w*max(0.,1.-d2/569.);
          air+=vec3(113.,26.,3.9)*heat*max(.095,dot(n,ray*inversesqrt(d2+.01)))/(4.+d2);
        }
        vec2 shade=texture2D(streetMap,(vWorld.xz+vec2(44.5,304.5))/vec2(320.,192.)).rg;
        float ground=1.-smoothstep(.07,4.91,abs(vWorld.y+72.));
        float open=(.77+.23*smoothstep(-72.,-66.,vWorld.y))*(1.-.68*shade.r*ground);
        ember+=vec3(.188,.073,.009)*shade.g*ground*(.24+.76*night);
        vec3 color=base*vTint*air*(.74+.48*age)*open;
        float light=exp(-length(vWorld-cameraPosition)*.0013);
        gl_FragColor=vec4(aerialPerspective(color,vWorld)+ember*light,1.);
        ${finish}
      }`
  });
}
