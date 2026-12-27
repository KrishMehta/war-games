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
    c.beginPath();
    c.rect(0,0,256,256);
    c.clip();
    rect(0,0,256,256,['#c7a983','#d6c3a8','#ad856f','#dfc8a2'][i%4]);
    for (let k = 0; k < 220; k++) {
      const a = rand()*256, b = rand()*256;
      beam(a,b,a+rand()*27,b+rand()*6,rand()*6,'#53322210');
    }
    const eaves = c.createLinearGradient(0,0,0,251);
    eaves.addColorStop(0,'#170d0acf');
    eaves.addColorStop(.45,'#25140a1d');
    eaves.addColorStop(.85,'#91624721');
    eaves.addColorStop(1,'#170e0a91');
    c.fillStyle = eaves;
    c.fillRect(0,0,256,256);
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
      const w = [104,97,121,109,104,0,114,156][i], x = (256-w)/2;
      const shutter = ['#6a5341','#42352b','#36504d','#763d2b','#455460'][i%5];
      // Deep timber reveals with pressed metal hinge straps and stone sills.
      rect(x-12,54,w+24,158,'#371e15a6');
      rect(x-19,44,w+38,12,'#926442');
      rect(x-17,47,w+34,10,'#311f13');
      rect(x-11,50,w+22,143,'#1a1514');
      rect(x-15,183,w+30,13,'#775134');
      rect(x-15,183,w+30,3,'#c3a16e');
      for (let j = 0; j < 3; j++) for (let k = 0; k < 4; k++) {
        const lit = i%3 !== 1 && (j!==2 || i!==6);
        const u = x+j*w/3, v = 56+k*31;
        // The glass mask lives in alpha so downsampled mullions stay dark.
        rect(u,v,w/3-5,27,lit ? ['#a14c1a','#eb9442','#ffbf70','#ffd799'][k] : '#354348');
        const glow = c.createLinearGradient(u,v,u+w/3,v+27);
        glow.addColorStop(0,'#2c1915a9');
        glow.addColorStop(.65,lit ? '#bb4d0c00' : '#4d655d2c');
        glow.addColorStop(1,'#d6954c77');
        c.fillStyle = glow;
        c.fillRect(u,v,w/3-5,27);
        if (lit) {
          c.globalCompositeOperation = 'destination-out';
          c.globalAlpha = (.28+.15*k)*(.66+.34*rand());
          rect(u,v,w/3-5,27,'#000');
          c.globalAlpha = 1;
          c.globalCompositeOperation = 'source-over';
        }
      }
      if (i===4) {
        rect(x-2,56,w,126,shutter);
        for (let k = 0; k < 8; k++) rect(x+k*w/8,57,2,125,'#211c1c');
        for (const y of [71,159]) rect(x, y, w, 7,'#29211f');
      } else if (i!==7) for (const side of [-1,1]) {
        const a = side < 0 ? x-52 : x+w+11;
        rect(a,61,42,129,'#27170f8a');
        rect(a,56,40,124,shutter);
        for (let k = 0; k < 7; k++) {
          rect(a,64+k*16,40,3,'#38251f');
          rect(a,67+k*16,40,2,'#997359');
        }
        for (const y of [73,156]) {
          rect(a,y,39,7,'#271d18');
          for (const dx of [7,31]) circle(a+dx,y+3,1.5,'#c89d6b');
        }
      }
    }
    if (i<8) for (const x of [7,249]) {
      rect(x,0,2,256,'#907052');
      for (const y of [18,237]) circle(x,y,3,'#a48152');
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

export function surfaces(stage: Stage, torches: T.Vector4[]) {
  const old = stage.world.castle.children[0] as T.Mesh<T.BufferGeometry,T.ShaderMaterial>;
  const m = stage.kit.mat;
  const crag = stage.scene.getObjectByName('Fractured rock 0') as T.Mesh<T.BufferGeometry,T.ShaderMaterial>;
  return new T.ShaderMaterial({
    side: T.DoubleSide,
    uniforms: {
      weatherTime: { value: 0 }, night: stage.world.night, stonework: old.material.uniforms.stonework,
      timber: { value: m.timber.map }, grain: { value: m.strata.map },
      pavingNormal: { value: m.cobble.normalMap }, cliff: crag.material.uniforms.cliff,
      paving: { value: m.cobble.map }, paint: { value: shopfronts() }, flow: { value: stage.world.flow },
      sunMap: { value: null }, streetMap: { value: null },
      torches: { value: torches },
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
      uniform sampler2D stonework, timber, grain, paving, pavingNormal, paint, flow, cliff;
      uniform vec4 fires[6], torches[3];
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
        vec4 shade=texture2D(streetMap,(vWorld.xz+vec2(44.5,304.5))/vec2(320.,192.));
        vec2 offset=(shade.ba-.5)*25.5;
        vec3 lampRay=normalize(vec3(offset.x,-67.75-vWorld.y,offset.y));
        vec3 air=vec3(.43,.56,.78)*(.77+.52*n.y)*(.71+.29*lit)
          + vec3(1.76,1.01,.52)*max(0.,dot(sun,n))*lit;
        float elevation=vWorld.y+72.;
        float tunnel=(1.-smoothstep(17.,20.,vWorld.x))*(1.-smoothstep(4.8,5.3,abs(vWorld.z+211.)))
          *(1.-smoothstep(9.8,10.2,elevation))*smoothstep(-.3,0.,elevation);
        float fade=1.-smoothstep(0.,19.,19.-vWorld.x);
        air*=mix(1.,.11+.17*fade,tunnel);
        float intensity=shade.g*(1.-smoothstep(2.,8.6,abs(elevation-4.5)));
        air+=vec3(1.57,.697,.186)*intensity*(.28+.72*max(0.,dot(lampRay,n)));
        float pool=.65+.35*cos((vWorld.x-18.9)*1.645);
        air+=vec3(1.95,.67,.11)*tunnel*pool*fade;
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
          if (slot==23.) base*=vec3(2.86,.88,.51)*(1.02+age*.67);
          if (slot==19.) base*=mix(vec3(.58,1.01,.77),vec3(.92,1.64,1.05),age);
          if (slot==5. || slot==19. || slot==23.) {
            vec3 weather=texture2D(flow,vWorld.xz*.063+vWorld.y*.037).rgb;
            float seam=smoothstep(.1,.42,stone.r);
            float moss=smoothstep(.54,.77,.41*age+.57*weather.b+.081*n.y);
            base=mix(base,vec3(.046,.059,.024)*(.51+seam),.5*moss);
            float wet=smoothstep(.27,.79,weather.g);
            base*=.62+.38*weather.r+.28*seam;
            vec3 glint=vec3(.094,.125,.18)*pow(max(0.,1.-dot(n,eye)),2.)*(.45+wet);
            glint+=vec3(.41,.25,.11)*lit*pow(max(0.,dot(n,normalize(eye+sun))),39.);
            ember+=glint*seam*(.24+.76*wet);
          }
          if (slot==10.) {
            base+=vec3(.099,.106,.114)*pow(max(0.,1.-dot(eye,n)),3.);
            ember+=vec3(.055,.038,.016)*lit*pow(max(0.,dot(n,normalize(eye+sun))),19.);
          }
        } else if (slot==16.) {
          base=texture2D(timber,uv).rgb*.94;
        } else if (slot==17. || slot==22.) {
          vec2 stoneUV=vWorld.xz*.16;
          base=texture2D(paving,stoneUV).rgb;
          vec3 relief=texture2D(pavingNormal,stoneUV).rgb*2.-1.;
          vec3 wet=texture2D(flow,vWorld.xz*.031).rgb;
          float film=smoothstep(.36,.71,wet.g+.14*wet.r-.057);
          vec3 slope=normalize(n+.56*vec3(relief.r,0.,relief.g));
          float polish=slot==22.? .08 : (.18+.63*film)*smoothstep(18.,32.,vWorld.x);
          float shine=pow(max(0.,dot(slope,normalize(lampRay+eye))),21.);
          float edge=pow(clamp(1.-dot(eye,slope),0.,1.),3.);
          base*=slot==22.? .35 : .61+.17*age-.25*film;
          base*=.65+.55*relief.b+.19*relief.g;
          ember+=(vec3(.059,.094,.123)*edge+vec3(.58,.21,.039)*intensity*shine)*polish;
          ember+=vec3(.049,.016,.004)*pool*fade*tunnel;
          if(slot==17. && abs(elevation)<.013) {
            for(int i=0;i<3;i++) {
              vec3 ray=torches[i].xyz-vWorld;
              float range=dot(ray,ray);
              float spark=torches[i].w*max(0.,1.-range/49.)/(1.+range);
              float streak=pow(max(0.,dot(slope,normalize(normalize(ray)+eye))),19.);
              ember+=vec3(.851,.298,.052)*spark*(.63+2.41*streak);
            }
            // Two worn tracks follow the road round the bend in the square.
            float lane=abs(uv.x-.5);
            float rut=1.-smoothstep(.012,.04,abs(lane-.122+.028*(wet.b-.5)));
            base*=1.-.26*rut;
            ember+=vec3(.034,.022,.009)*rut*film;
          }
        } else if (slot==18.) {
          // The same tilted mineral beds continue through the mine cut.
          vec3 fold=textureLod(flow,vWorld.xz*.0019+vWorld.y*.00092,3.3).rgb;
          vec3 p=vWorld*.031+.084*(fold-.5);
          p.y+=.21*p.x-.16*p.z;
          vec3 w=n*n;
          vec3 side=texture2D(cliff,p.zy).rgb, top=texture2D(cliff,p.xz).rgb, front=texture2D(cliff,p.xy).rgb;
          vec3 g=vec3(0.,side.b-.5,side.g-.5)*w.x+vec3(top.g-.5,0.,top.b-.5)*w.y
            +vec3(front.g-.5,front.b-.5,0.)*w.z;
          vec3 stone=normalize(n+2.52*(g-n*dot(n,g)));
          float bed=dot(w,vec3(side.r,top.r,front.r));
          float relief=clamp(.86+3.74*(bed-.5),.13,1.74);
          float lichen=smoothstep(.56,.91,stone.y*.51+.59*fold.g);
          vec3 seams=texture2D(grain,vec2(p.x+.57*p.z,p.y)*2.77).rgb;
          vec3 granite=mix(vec3(.097,.12,.15),vec3(.194,.185,.164),fold.g);
          base=mix(granite,vec3(.068,.107,.046),lichen)*(.72+3.78*seams.g)*relief;
          air=vec3(.29,.4,.57)*(.64+.49*stone.y)+vec3(1.14,.733,.44)*lit*max(0.,dot(stone,sun));
        } else if (slot==20.) {
          float inside=mix(1.,.22+.59*fade,tunnel);
          ember=vec3(2.17,.842,.127)*flicker*(.74+.47*age)*inside;
          base=vec3(.04);
        } else if (slot==21.) {
          base=vec3(.73+.14*step(.5,fract(uv.x*5.)));
        } else {
          float k=slot-24.;
          float room=fract(dot(floor(uv),vec2(.6161,.3352))+vTint.r*3.71+slot*.357);
          if (k<5.) k=mod(k+floor(5.*room),5.);
          float size=slot==34. ? 2. : 1.;
          vec2 origin=vec2(mod(k,4.),4.-floor(k/4.)-size);
          vec2 p=(origin+size*(.014+.972*fract(uv)))*.25;
          vec4 pigment=textureGrad(paint,p,dx*size*.243,dy*size*.243);
          base=pigment.rgb;
          if (slot==34.) {
            if (length(uv-.5)>.499) discard;
            ember=base*vec3(.79,.55,.22);
          } else if (slot<32.) {
            vec3 fleck=texture2D(timber,vec2(vWorld.x+vWorld.z,vWorld.y)*.21).rgb;
            float pane=1.-pigment.a;
            base*=.46+.43*age+1.63*fleck.r;
            base=mix(base,vec3(.043,.047,.051),smoothstep(.04,.19,pane));
            float warmth=.18+.85*smoothstep(.22,.84,room);
            float light=dot(pigment.rgb,vec3(.7,.25,.05));
            ember=vec3(2.31,.763,.149)*pane*flicker*warmth*(.81+.64*light);
            ember+=vec3(.049,.021,.003)*warmth*pow(max(0.,1.-length(fract(uv)-.5)*2.),2.);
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
        float ground=1.-smoothstep(.07,4.91,abs(elevation));
        float open=(.77+.23*smoothstep(-72.,-66.,vWorld.y))*(1.-.68*shade.r*ground);
        ember+=vec3(.127,.044,.007)*shade.g*ground*(.58+.42*night);
        ember+=vec3(.051,.021,.004)*tunnel*pool*fade;
        vec3 color=base*vTint*air*(.74+.48*age)*open;
        float light=exp(-length(vWorld-cameraPosition)*.0013);
        gl_FragColor=vec4(aerialPerspective(color,vWorld)+ember*light,1.);
        ${finish}
      }`
  });
}
