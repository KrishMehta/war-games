import * as T from 'three';

import type { Ground } from '../sim/land';
import { sunlight } from '../world/light';
import type { Stage } from './stage';
import { integrate, scatterPass } from './scatter';
import { V } from './kit';

const fullscreen = /*glsl*/ `
varying vec2 vUv;
void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}
`;
// Low-pass before each reduction so a white-hot spark doesn't skip between
// samples. The first pass has a soft knee in brightness, preserving hue.
const reduce = /* glsl */ `
varying vec2 vUv;
uniform sampler2D source;
uniform vec2 pixel;
uniform bool extract;
vec3 highlight(vec2 delta) {
  vec3 c=texture2D(source,vUv+delta*pixel).rgb;
  if(!extract) return c;
  float energy=max(c.r,max(c.g,c.b));
  float knee=clamp(energy-.45,0.,.57);
  float amount=max(knee*knee/.95,energy-.67);
  return c*(min(7.5,amount)/max(.0001,energy));
}
void main(){
  vec3 sum=.25*highlight(vec2(0.));
  sum+=.125*(highlight(vec2(-.71,-.71))+highlight(vec2(.71,-.71))
            +highlight(vec2(-.71,.71))+highlight(vec2(.71,.71)));
  sum+=.0625*(highlight(vec2(-1.52,0.))+highlight(vec2(1.52,0.))
             +highlight(vec2(0.,-1.52))+highlight(vec2(0.,1.52)));
  gl_FragColor=vec4(sum,1.);
}`;
const finish = /*glsl*/ `
varying vec2 vUv;
uniform sampler2D radiance;
uniform sampler2D surface;
uniform sampler2D halo;
uniform sampler2D glow;
uniform sampler2D mistGlow;
uniform float night;
uniform vec2 lens;
uniform vec2 pixel;
uniform vec2 frustum;
uniform vec2 offset;
uniform vec3 sunScreen;
uniform float aspect;
uniform float strength;
uniform float portrait;
uniform float still;
float zAt(vec2 uv) {
  float d=texture2D(surface,uv).x;
  return lens.x*lens.y/(lens.y-d*(lens.y-lens.x));
}
${integrate}
// Include lens shift in the reconstructed view position when the
// camera frames the selected rider to one side of the pointer controls.
vec3 at(vec2 uv,float z){return vec3((uv*2.-1.+offset)*frustum,-1.)*z;}
float noise(vec2 uv){return fract(52.982*fract(dot(uv,vec2(.06711056,.00583715))));}
float occlusion(float z, float randomness){
 vec3 p=at(vUv,z);
 vec3 normal=normalize(cross(dFdx(p),dFdy(p)));
 if(z>214.||strength<.1)return 1.;
 float nearModel=step(.001,portrait)*(1.-smoothstep(4.5,5.8,z));
 float reach=mix(.49+.018*max(0.,z-35.),.062,nearModel);
 vec2 radius=min(vec2(.14),vec2(reach)/(z*frustum));
 float n=randomness*6.283;
 vec2 dir=vec2(sin(n),cos(n));
 float ambient=0.;
 for(int i=0;i<12;i++){
   float t=(float(i)+.85)/12.;
   vec2 uv=vUv+dir*(t*t*.85+.019)*radius;
   vec3 off=at(uv,zAt(uv))-p;
   float dist=length(off);
   float lift=max(0.,dot(off,normal)/(dist+.001)-.11);
   ambient+=lift*(1.-smoothstep(.021,reach*1.49,dist));
   dir=mat2(-.73737,.67549,-.67549,-.73737)*dir;
 }
 float weight=1.-smoothstep(105.,214.,z);
 return clamp(1.-strength*weight*ambient*.114,.54,1.);
}
// A shallow lens in the model viewer. Reject taps on the rider so a bright
// sky cannot smear a dark strand of hair or a blade across the silhouette.
vec3 rackFocus(vec3 sharp,float z,float seed){
 if(portrait==0.)return sharp;
 float plane=mix(4.58,2.08,clamp((portrait-.18)/.82,0.,1.));
 if(z<plane)return sharp;
 float blur=smoothstep(plane,plane+3.3,z);
 float radius=mix(.0041,.009,portrait)*blur;
 vec2 dir=vec2(cos(6.283*seed),sin(6.283*seed));
 vec3 sum=sharp;
 float weight=1.;
 for(int k=0;k<16;k++){
    vec2 uv=vUv+dir*vec2(1./aspect,1.)*radius*sqrt((float(k)+1.)/16.);
    float w=smoothstep(plane-.10,plane+.22,zAt(uv));
    sum+=texture2D(radiance,uv).rgb*w;
    weight+=w;
    dir=mat2(-.73737,.67549,-.67549,-.73737)*dir;
 }
 return sum/weight;
}
// Local luminance contrast, bounded by the centre colour. Strong edges
// (horns on sky, pennant on stone) and the rider's face stay untouched.
vec3 detail(vec3 c, float z) {
 if(portrait>0.||z<1.) return c;
 vec2 o=1.15*pixel;
 vec3 mean=(texture2D(radiance,vUv+vec2(o.x,0.)).rgb+
            texture2D(radiance,vUv-vec2(o.x,0.)).rgb+
            texture2D(radiance,vUv+vec2(0.,o.y)).rgb+
            texture2D(radiance,vUv-vec2(0.,o.y)).rgb)*.25;
 vec3 luma=vec3(.2126,.7152,.0722);
 float l=dot(c,luma);
 float contrast=(l-dot(mean,luma))/(l+.035);
 float limit=1.-smoothstep(.23,.7,abs(contrast));
 return c*(1.+.29*contrast*limit);
}
void main(){
 float z=zAt(vUv);
 float r=noise(gl_FragCoord.xy);
 vec3 value=rackFocus(texture2D(radiance,vUv).rgb,z,r);
 float contact=occlusion(z,r);
 float sitter=step(.001,portrait)*(1.-smoothstep(3.5,5.5,z));
 value=detail(value,z)*mix(contact,.27+.73*contact,sitter);
 value=scatterLight(value,z);
 vec3 bloom=texture2D(halo,vUv).rgb*.077+texture2D(glow,vUv).rgb*.107+texture2D(mistGlow,vUv).rgb*.146;
 value+=bloom*(1.-.47*sitter);
 vec2 d=(vUv-sunScreen.xy)*vec2(aspect,1.);
 float radius=length(d);
 float warmth=exp(-radius*4.)*.041+exp(-radius*12.)*.082;
 // Sample the actual low-frequency light at the sun's position. A cliff
 // crossing the sun cuts the glare, even during the launch camera sweep.
 float visible=clamp(texture2D(mistGlow,clamp(sunScreen.xy,vec2(.0),vec2(1.))).r*1.5,0.,1.);
 value+=vec3(1.,.57,.252)*warmth*sunScreen.z*visible*(.28+.72*smoothstep(1.,26.,z));

 float lum=dot(value,vec3(.2126,.7152,.0722));
 float low=1.-smoothstep(.01,.26,lum);
 float near=1.-smoothstep(26.,116.,z);
 float fill=1.+(.15*near+.35*night)*low;
 value=mix(vec3(lum),value,mix(1.052,.952,sitter));
 vec3 cold=mix(vec3(.892,.996,1.094),vec3(.924,1.,1.024),night);
 vec3 hot=mix(vec3(1.095,1.022,.934),vec3(1.016,.997,1.014),night);
 value*=mix(mix(hot,cold,low)*fill,vec3(1.,.984,.965),sitter);
 value+=vec3(.0018,.0026,.0035)*low;
 value*=1.+.07*smoothstep(.078,.8,lum);
 if(still>=0.){
   // A single wave drains warm daylight out of the valley. Leave the
   // companion, suspended gold and fire on the target luminous.
   float distanceToCentre=length((vUv-.5)*vec2(min(aspect,1.77),1.));
   float front=1.8*still-.38;
   float held=smoothstep(-.19,.26,front-distanceToCentre);
   float gold=smoothstep(.12,.48,(value.r-value.b)/(.08+value.r));
   float spark=gold*smoothstep(.04,.19,value.r)*(1.-smoothstep(38.,91.,z));
   vec3 silver=vec3(.54,.83,1.16)*dot(value,vec3(.23,.66,.11));
   float drain=.81*held*(1.-.95*spark);
   value=mix(value,silver,drain);
   float ring=1.-smoothstep(.0,.084,abs(front-distanceToCentre));
   value+=vec3(.157,.105,.029)*ring*ring*(.25+min(.74,lum));
 }
 gl_FragColor=vec4(max(vec3(0.),value),1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 gl_FragColor.rgb=(gl_FragColor.rgb-.3)*mix(1.052,.995,sitter)+.3+vec3((r-.5)*.005);
}`;

function pass(fragmentShader: string, uniforms: Record<string, T.IUniform>) {
  return new T.ShaderMaterial({
    uniforms,
    vertexShader: fullscreen,
    fragmentShader,
    depthTest: false,
    depthWrite: false
  });
}

export class Grade {
  private readonly output = new T.Scene();
  private readonly screen = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly model: T.Mesh<T.PlaneGeometry, T.ShaderMaterial>;
  private readonly hdr = new T.WebGLRenderTarget(2, 2, {
    type: T.HalfFloatType,
    depthBuffer: true,
    depthTexture: new T.DepthTexture(2, 2, T.UnsignedIntType)
  });
  private readonly glow = Array.from({ length: 5 }, () =>
    new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType, depthBuffer: false }));
  private readonly reduce = pass(reduce, {
    source: { value: this.hdr.texture },
    pixel: { value: new T.Vector2() },
    extract: { value: true }
  });
  private readonly grade = pass(finish, {
    radiance: { value: this.hdr.texture },
    surface: { value: this.hdr.depthTexture },
    mist: { value: null },
    halo: { value: this.glow[1].texture },
    glow: { value: this.glow[2].texture },
    mistGlow: { value: this.glow[4].texture },
    night: { value: 0 },
    lens: { value: new T.Vector2() },
    pixel: { value: new T.Vector2() },
    frustum: { value: new T.Vector2() },
    offset: { value: new T.Vector2() },
    sunScreen: { value: V() },
    aspect: { value: 1 },
    strength: { value: 1 },
    portrait: { value: 0 },
    still: { value: -1 }
  });
  private readonly enabled: boolean;
  private allocated = false;
  private size = new T.Vector2();
  private sun = sunlight;
  private fog?: ReturnType<typeof scatterPass>;
  private vec = V();

  constructor(private renderer: T.WebGLRenderer, private world: Stage['world'], private land: Ground) {
    this.enabled = renderer.extensions.has('EXT_color_buffer_float');
    this.model = new T.Mesh(new T.PlaneGeometry(2, 2), this.grade);
    this.model.frustumCulled = false;
    this.output.add(this.model);
    this.reduce.toneMapped = false;
  }

  render(scene: T.Scene, camera: T.PerspectiveCamera, q: number, portrait = 0, night = 0, held = -1) {
    const renderer = this.renderer;
    const direct = !this.enabled || q < 2;
    renderer.domElement.classList.toggle('held-light', direct && held >= 0);
    if (direct) {
      this.world.sheetOpacity.value = 1;
      if (this.allocated) {
        this.fog?.dispose();
        this.fog = undefined;
        this.hdr.dispose();
        for (const level of this.glow) level.dispose();
        this.allocated = false;
      }
      renderer.render(scene, camera);
      return;
    }
    this.world.sheetOpacity.value = .24;
    this.fog ??= scatterPass(fullscreen, this.hdr, this.world, this.land);
    this.allocated = true;
    renderer.getDrawingBufferSize(this.size);
    const { x: w, y: h } = this.size;
    const samples = q >= 3 ? 4 : 2;
    if (this.hdr.width !== w || this.hdr.height !== h || this.hdr.samples !== samples) {
      if (this.hdr.samples !== samples && this.hdr.width === w && this.hdr.height === h) this.hdr.dispose();
      this.hdr.setSize(w, h);
      this.hdr.samples = samples;
      let width = w, height = h;
      for (const level of this.glow) {
        width = Math.max(1, Math.ceil(width / 2));
        height = Math.max(1, Math.ceil(height / 2));
        level.setSize(width, height);
      }
    }
    renderer.setRenderTarget(this.hdr);
    renderer.render(scene, camera);
    this.fog.update(camera, q);
    this.model.material = this.fog.material;
    renderer.setRenderTarget(this.fog.target);
    renderer.render(this.output, this.screen);
    this.model.material = this.fog.filter;
    renderer.setRenderTarget(this.fog.filtered);
    renderer.render(this.output, this.screen);
    this.grade.uniforms.mist.value = this.fog.filtered.texture;
    this.model.material = this.reduce;
    const u = this.reduce.uniforms;
    let source = this.hdr;
    for (const level of this.glow) {
      u.source.value = source.texture;
      u.extract.value = source === this.hdr;
      u.pixel.value.set(1 / source.width, 1 / source.height);
      renderer.setRenderTarget(level);
      renderer.render(this.output, this.screen);
      source = level;
    }
    const g = this.grade.uniforms;
    g.night.value = night;
    g.still.value = held;
    g.portrait.value = portrait;
    g.aspect.value = camera.aspect;
    g.pixel.value.set(1 / w, 1 / h);
    g.frustum.value.set(1 / camera.projectionMatrix.elements[0], 1 / camera.projectionMatrix.elements[5]);
    g.offset.value.set(camera.projectionMatrix.elements[8], camera.projectionMatrix.elements[9]);
    g.lens.value.set(camera.near, camera.far);
    const intensity = T.MathUtils.smoothstep(camera.getWorldDirection(this.vec).dot(this.sun), 0.18, 0.84);
    this.vec.copy(camera.position).addScaledVector(this.sun, 1000).project(camera);
    g.sunScreen.value.set(this.vec.x * 0.5 + 0.5, this.vec.y * 0.5 + 0.5, intensity * (1 - night));
    g.strength.value = q >= 3 ? 1.3 : 1.06;
    this.model.material = this.grade;
    renderer.setRenderTarget(null);
    renderer.render(this.output, this.screen);
  }
}
