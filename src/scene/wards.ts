import * as T from 'three';

import { ease, type Point } from '../sim/course';
import { wards } from '../sim/posts';
import { random } from './kit';

// The simulation crosses a plane. Let its two luminous skins ripple on
// either side, keeping the strongest reflection on the actual boundary.
export function wardLight(z: number, reduced: boolean) {
  return (1 - ease(Math.abs(z - wards) / 115)) * (reduced ? .48 : 1);
}

const fragment = /* glsl */ `
  uniform sampler2D flow;
  uniform vec3 crossing;
  uniform float time, layer, drive;
  varying vec3 field;
  varying float reach;
  float hairline(float d,float width) {
    float aa=max(.038,fwidth(d));
    return (1.-smoothstep(max(0.,width-aa),width+aa,abs(d)))*min(1.,width*1.7/aa);
  }

  // Fragments of an incised seal. Each anchor is held to the same place
  // in the world, even as two depths of light run past one another.
  vec3 inlay(vec2 p, float broken) {
    float node=floor((p.x+139.)/136.);
    float x=(fract((p.x+139.)/136.)-.5)*136.;
    float y=p.y-77.-9.*sin(node*4.21);
    float signum=mod(node,2.)*2.-1.;
    float r=length(vec2(x,y*1.08));
    float point=length(vec2(x,y*.72));
    float a=atan(y,x);
    float lobe=abs(x)+.61*abs(y);
    float rays=hairline(lobe-10.,.33)*(1.-smoothstep(6.,12.,abs(x)));
    float seal=hairline(r-15.,.31)*smoothstep(.11,.73,abs(sin(a*2.+node)));
    seal+=hairline(r-16.54,.18)*smoothstep(.14,.91,cos(a*4.));
    seal+=hairline(r-5.75,.29)+rays;
    float stitch=abs(sin(a*14.))*r*.062;
    seal+=hairline(stitch,.18)*smoothstep(16.,17.,r)*(1.-smoothstep(17.2,18.7,r));
    float spur=hairline(x,.22)*(1.-smoothstep(6.,34.,abs(y)));
    float tail=sin(.0462*x)*8.7*signum;
    float chain=hairline(abs(y-tail)-(.205*abs(x)+.0018*x*x),.21);
    chain*=smoothstep(17.,26.,abs(x))*(1.-smoothstep(37.,67.,abs(x)));
    float shine=.75+.25*cos(a*3.+node+time*.47);
    float pointLight=exp(-point*.55)+.52*exp(-abs(x)*2.7-abs(y)*.133);
    return vec3(1.86,.971,.305)*(seal*.88+spur*.72+chain*.48)*shine*broken
      +vec3(2.18,1.74,.92)*pointLight;
  }

  void main() {
    vec2 p=field.xy;
    float t=time;
    vec2 uv=p*vec2(.003,.0021);
    float sway=sin(.024*p.x+t*.203)+.46*sin(.067*p.x-t*.32);
    vec3 cloud=texture2D(flow, uv*vec2(.79,.51)+vec2(-t*.008,.3*layer)).rgb;
    float arc=74.+29.*sway+65.*(cloud.r-.5)+36.*layer;
    float curl=8.*sin(.019*p.x+.012*p.y+t*.38);
    float height=p.y-arc;
    float bend=p.x+curl+height*(.114+.058*sway)+12.*(cloud.g-.5);
    float h=height*.009;
    vec3 ridge=texture2D(flow,vec2(bend*.013+.024*t,uv.y*.14-t*.006)).rgb;
    float filament=texture2D(flow,vec2(bend*.112+.07*t,.00078*p.y-t*.016)).r;
    vec3 rift=texture2D(flow,uv*vec2(3.3,1.38)-vec2(t*.014,t*.043)+.111*ridge.gb).rgb;
    float open=smoothstep(.21,.76,ridge.r*.69+.31*cloud.b);
    float stream=smoothstep(.19,.91,filament+.32*(ridge.g-.41));
    float edge=h+.24*(rift.g-.52)+.16*(ridge.g-.5);
    float arch=exp(-abs(edge)*1.76);
    float band=smoothstep(-.32,.24,edge)*exp(-max(0.,edge)*1.5);
    float fringe=.25*exp(-abs(edge)*66.)+.022*exp(-abs(edge-.064)*107.);
    float clear=smoothstep(.21,.74,cloud.g*.68+.32*rift.r);
    float light=(.124+.91*open)*(.25+.61*stream)*(.48+.52*clear);
    vec3 opal=mix(vec3(.061,.49,.73),vec3(.106,.89,.823),smoothstep(.09,.84,rift.r));
    vec3 sky=mix(opal,vec3(.26,.181,.794),smoothstep(.07,.81,edge));
    vec3 radiance=sky*(band*1.46+.26*arch)*light;
    radiance+=vec3(.079,.143,.53)*exp(-abs(edge+.28)*1.44)*(.17+.19*rift.b);
    radiance+=vec3(.51,.93,1.26)*fringe*(.29+open);
    float transparency=1.-.52*layer;
    float heightFade=1.-.86*smoothstep(95.,242.,p.y);
    transparency*=heightFade;
    if(layer<.5) {
      float broken=smoothstep(.2,.66,rift.r*.6+.4*cloud.g);
      radiance+=inlay(p,broken)*(.72+.28*open);
      // Arc outward around the approaching mount, leaving a clear opening.
      vec2 delta=p-crossing.xy;
      float ring=length(vec2(delta.x,delta.y*1.26));
      float gap=1.-smoothstep(.0,52.,abs(crossing.z));
      float wake=exp(-.075*abs(ring-(18.+.91*max(-crossing.z,0.)+8.*(rift.g-.5))));
      radiance+=vec3(.119,.77,.99)*gap*wake*(.34+ridge.r)*drive;
      transparency*=1.-.9*gap*(1.-smoothstep(11.,49.,ring));
    }
    float outside=1.-smoothstep(726.,995.,abs(p.x));
    outside*=1.-smoothstep(210.,342.,abs(p.y-80.));
    // Ease out before the camera itself passes through the surface.
    float behind=1.-smoothstep(-53.,24.,crossing.z);
    transparency*=outside*smoothstep(4.,61.,reach)*(1.-.93*behind);
    #ifdef TONE_MAPPING
      gl_FragColor=vec4(sqrt(clamp(radiance*.31,vec3(0.),vec3(1.))),transparency*.68);
    #else
      gl_FragColor=vec4(radiance,transparency*.68);
    #endif
  }
`;

function shimmer() {
  const rng = random(6202);
  const g = new T.BufferGeometry();
  const points: number[] = [], variation: number[] = [];
  for (let i = 0; i < 1840; i++) {
    points.push((rng()-.5)*920, rng()*296-71, 67*(rng()-.5));
    variation.push(rng(), rng(), rng());
  }
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  g.setAttribute('variation', new T.Float32BufferAttribute(variation, 3));
  return g;
}

export class Wards {
  readonly root = new T.Group();
  private clock = { value: 0 };
  private crossing = { value: new T.Vector3() };
  private drive = { value: 1 };
  private veil: T.Mesh;
  private sparks: T.Points;

  constructor(flow: T.Texture) {
    this.root.position.z = wards;
    this.root.name = 'Southeastern wards';
    const uniforms = {
      flow: { value: flow }, time: this.clock, crossing: this.crossing, drive: this.drive
    };
    const additive = { transparent: true, depthWrite: false, blending: T.AdditiveBlending };
    const skin = new T.PlaneGeometry(2020, 784, 180, 16);
    const curtain = (layer: number) => {
      const mesh = new T.Mesh(skin, new T.ShaderMaterial({
        ...additive,
        uniforms: { ...uniforms, layer: { value: layer } },
        side: T.DoubleSide, forceSinglePass: true,
        vertexShader: /* glsl */ `
          uniform float time, layer;
          varying vec3 field;
          varying float reach;
          void main(){
            vec3 p=position;
            p.z+=sin(p.x*.022+time*.227)*6.8+sin(p.x*.045+time*.149-p.y*.006)*3.;
            p.z+=layer*(-48.+24.*sin(p.x*.029+time*.34+.001*p.y));
            field=p;
            vec4 view=modelViewMatrix*vec4(p,1.);
            reach=-view.z;
            gl_Position=projectionMatrix*view;
          }
        `,
        fragmentShader: fragment
      }));
      mesh.renderOrder = -70 - layer;
      return mesh;
    };
    this.veil = curtain(1);
    this.sparks = new T.Points(shimmer(), new T.ShaderMaterial({
      ...additive, uniforms,
      vertexShader: /* glsl */ `
        uniform float time, drive;
        attribute vec3 variation;
        varying vec3 spark;
        void main(){
          float f=variation.x;
          vec3 p=position;
          p.y=mod(p.y+71.+time*(.7+f*1.97),296.)-71.;
          p.x+=5.*sin(f*201.+time*(.36+f*.29));
          p.z+=2.4*sin(f*241.+time*.42);
          vec4 view=modelViewMatrix*vec4(p,1.);
          float d=max(-view.z,1.);
          gl_Position=projectionMatrix*view;
          gl_PointSize=clamp((1.+3.4*variation.z)*128./d,1.3,14.);
          float pulse=.49+.31*sin(variation.y*319.+time*(.64+f*.72));
          float fade=smoothstep(5.,35.,d)*(1.-smoothstep(290.,525.,d))*smoothstep(-70.,55.,p.y)*(1.-smoothstep(136.,224.,p.y));
          spark=mix(vec3(.38,1.17,2.04),vec3(2.2,1.24,.48),step(.74,f))*fade*pulse*drive;
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec3 spark;
        void main(){
          vec2 r=gl_PointCoord-.5;
          gl_FragColor=vec4(spark,exp(-19.*dot(r,r)));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `
    }));
    this.sparks.renderOrder = -69;
    this.root.add(this.veil, curtain(0), this.sparks);
  }

  update(t: number, eye: Point, rider: Point, night: boolean, reduced: boolean, quality: number) {
    this.root.visible = night && eye.z > wards - 250;
    if (!this.root.visible) return;
    this.drive.value = reduced ? .35 : 1;
    this.clock.value = reduced ? 0 : t;
    this.crossing.value.set(rider.x, rider.y, rider.z - wards);
    this.veil.visible = quality > 0;
    this.sparks.visible = !reduced;
  }
}
