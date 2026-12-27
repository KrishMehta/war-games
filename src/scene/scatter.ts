import { Matrix3, ShaderMaterial, Vector2, Vector3, WebGLRenderTarget, HalfFloatType, type PerspectiveCamera } from 'three';

import { ridgeShadows, shadowSpan, vaporField } from '../world/clouds';
import { directions } from '../world/light';
import type { Ground } from '../sim/land';
import type { Stage } from './stage';

// March a sparse bank of mist and the sunlit gaps above it. Work at a
// lower resolution than the flight scene and end each ray on its first
// solid surface. Keep the camera shift when reconstructing title rays.
const fragmentShader = /* glsl */ `
  varying vec2 vUv;
  ${directions}
  uniform highp sampler3D vapor;
  uniform sampler2D ridge;
  uniform sampler2D flow;
  uniform sampler2D surface;
  uniform vec2 lens;
  uniform vec2 frustum;
  uniform vec2 offset;
  uniform mat3 axes;
  uniform vec3 eye;
  uniform float time;
  uniform float night;
  uniform int steps;
  void main() {
    vec3 view = vec3((vUv*2.-1.+offset)*frustum, -1.);
    vec3 ray = normalize(axes*view);
    float vz = texture2D(surface,vUv).x;
    float z = lens.x*lens.y/(lens.y-vz*(lens.y-lens.x));
    float last = min(z*length(view),1470.);
    float first = 48.;
    if (ray.y>.001) last=min(last,(370.-eye.y)/ray.y);
    if (last<=first) { gl_FragColor=vec4(0.,0.,0.,1.); return; }

    vec2 bearing=normalize(sun.xz);
    mat2 shadowBasis=mat2(-bearing.y,bearing.x,bearing.x,bearing.y);
    float toward=clamp(dot(sun,ray),.0,1.);
    float forward=pow(toward,9.);
    float gleam=pow(toward,42.);
    float lunar=pow(clamp(dot(moonRay,ray),0.,1.),11.);
    vec3 direct=mix(vec3(1.,.573,.253)*(.365+1.33*forward+1.58*gleam),
                    vec3(.123,.224,.34)*(.37+lunar),night);
    vec3 sky=mix(vec3(.179,.295,.431),vec3(.025,.061,.116),night);
    vec2 wind=vec2(.0037,.00435)*time;
    vec3 gust=vec3(1.73,.02,-.71)*time;
    float spacing=(last-first)/float(steps);
    float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
    vec3 radiance=vec3(0.);
    float through=1.;
    for(int i=0;i<steps;i++) {
      float r=first+spacing*(float(i)+.18+.64*jitter);
      vec3 p=eye+ray*r;
      // The same two projected weather layers cast moving shadows on the ground.
      vec2 uv=shadowBasis*(p.xz-p.y*sun.xz/sun.y)*vec2(.00129,.00061);
      vec3 bank=textureLod(flow,uv-wind,3.65).rgb;
      float cover=.77*bank.r+.23*textureLod(flow,uv*2.03-wind*2.34+.085*bank.gb,3.7).r;
      float shield=textureLod(ridge,.5+shadowBasis*p.xz/${shadowSpan}.,0.).r*1020.-320.;
      float clear=smoothstep(-12.,21.,p.y-shield)*(1.-smoothstep(.31,.71,cover));
      float open=smoothstep(-230.,182.,p.y);
      float high=smoothstep(170.,790.,length(p.xz));
      float contour=textureLod(flow,(p.xz-gust.xz)*.00094,2.4).r;
      float altitude=p.y+24.-high*122.+(contour-.5)*136.;
      float sheet=1.-smoothstep(9.,53.+47.*high,abs(altitude));
      float floorMist=1.-smoothstep(4.,42.,abs(p.y+196.));
      float fog=0.;
      float brightness=0.;
      if(sheet+floorMist>.001) {
        vec3 q=(p-gust)*vec3(.0019,.0036,.00168);
        float bulk=texture(vapor,q).r;
        float detail=texture(vapor,q*2.62+vec3(.32,0.,.31)-time*.0015).r;
        float field=.68*bulk+.32*detail;
        float m=max(sheet,floorMist*.85);
        fog=smoothstep(.48,.78,field+.29*(m-1.))*m*(.00132+.00213*high);
        // A second lookup towards the light shadows the inside of a billow.
        float fringe=texture(vapor,q+vec3(.060,.049,-.042)).r;
        brightness=(.26+1.22*smoothstep(-.17,.21,bulk-fringe))*(.18+.82*clear);
      }
      float fade=smoothstep(48.,203.,r)*(1.-smoothstep(1020.,1470.,r));
      fog*=fade;
      float scattering=.000074*fade*(1.-smoothstep(146.,355.,p.y));
      float attenuation=exp(-(fog+scattering)*spacing);
      vec3 light=sky*(.48+.64*open)+direct*brightness;
      radiance+=through*spacing*(light*fog+
        scattering*(sky*.38+direct*clear*(.62+5.15*forward)));
      through*=attenuation;
    }
    gl_FragColor=vec4(radiance,through);
  }
`;

// Interpolate only between rays ending at comparable depths. In particular,
// no bright cloud texel should sit in front of a rider, pole or wing tip.
export const integrate = /* glsl */ `
  uniform sampler2D mist;
  vec3 scatterLight(vec3 color, float z) {
    if(z<32.) return color;
    vec2 grid=vec2(textureSize(mist,0));
    vec2 cell=vUv*grid-.5;
    vec2 origin=floor(cell);
    vec2 lower=1.-fract(cell);
    vec4 sum=vec4(0.);
    float total=0.;
    for(int i=0;i<4;i++){
      vec2 offset=vec2(i%2,i/2);
      vec2 pos=(origin+offset+.5)/grid;
      vec2 weight=mix(lower,1.-lower,offset);
      float other=min(zAt(pos),1350.);
      float agreement=clamp(1.-abs(other-min(z,1350.))/(22.+min(z,1350.)*.42),0.,1.);
      float w=weight.x*weight.y*agreement;
      sum+=texture2D(mist,pos)*w;
      total+=w;
    }
    float mixIn=smoothstep(32.,79.,z)*smoothstep(0.,.32,total);
    return mix(color,(color*sum.a+sum.rgb)/max(.001,total),mixIn);
  }
`;

export function scatterPass(vertexShader: string, hdr: WebGLRenderTarget, world: Stage['world'], land: Ground) {
  const target = new WebGLRenderTarget(2, 2, { type: HalfFloatType, depthBuffer: false });
  const filtered = target.clone();
  const vapor = vaporField();
  const ridge = ridgeShadows((x, z) => land.base(x, z));
  const uniforms = {
    vapor: { value: vapor }, ridge: { value: ridge }, flow: { value: world.flow },
    surface: { value: hdr.depthTexture }, time: world.weatherTime, night: world.night,
    lens: { value: new Vector2() }, frustum: { value: new Vector2() }, offset: { value: new Vector2() },
    eye: { value: new Vector3() }, axes: { value: new Matrix3() }, steps: { value: 22 }
  };
  const material = new ShaderMaterial({
    vertexShader, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false
  });
  const filter = new ShaderMaterial({
    vertexShader, depthTest: false, depthWrite: false, toneMapped: false,
    uniforms: { surface: uniforms.surface, lens: uniforms.lens, source: { value: target.texture } },
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      uniform sampler2D source;
      uniform sampler2D surface;
      uniform vec2 lens;
      float depth(vec2 uv) {
        float d=texture2D(surface,uv).r;
        return lens.x*lens.y/(lens.y-d*(lens.y-lens.x));
      }
      void main() {
        float z=depth(vUv);
        vec2 pixel=1./vec2(textureSize(source,0));
        vec4 color=vec4(0.);
        float total=0.;
        for(int i=0;i<9;i++) {
          vec2 d=vec2(i%3-1,i/3-1);
          vec2 uv=vUv+d*pixel;
          float w=(1.-.245*dot(d,d))*(1.-smoothstep(.033,.23,abs(z-depth(uv))/z));
          color+=texture2D(source,uv)*w;
          total+=w;
        }
        gl_FragColor=color/total;
      }
    `
  });
  return {
    target,
    material,
    filter,
    filtered,
    update(camera: PerspectiveCamera, quality: number) {
      const ratio = quality === 3 ? .45 : 1 / 3;
      target.setSize(Math.max(1, Math.ceil(hdr.width * ratio)), Math.max(1, Math.ceil(hdr.height * ratio)));
      filtered.setSize(target.width, target.height);
      const m = camera.projectionMatrix.elements;
      uniforms.lens.value.set(camera.near, camera.far);
      uniforms.offset.value.set(m[8], m[9]);
      uniforms.frustum.value.set(1 / m[0], 1 / m[5]);
      uniforms.eye.value.copy(camera.position);
      uniforms.axes.value.setFromMatrix4(camera.matrixWorld);
      uniforms.steps.value = quality === 3 ? 44 : 28;
    },
    dispose() {
      target.dispose();
      filtered.dispose();
      filter.dispose();
      material.dispose();
      vapor.dispose();
      ridge.dispose();
    }
  };
}
