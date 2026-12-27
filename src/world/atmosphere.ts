import { BackSide, BoxGeometry, Mesh, RepeatWrapping, ShaderMaterial, type Texture } from 'three';

import { ArtSampler } from '../art';
import { directions } from './light';

export const asset = (name: string) => import.meta.env.BASE_URL + 'world/' + name;
export const sampler = new ArtSampler();

export const atmosphere = /* glsl */ `
  ${directions}
  const vec3 beam = vec3(1., .468, .164);
  const vec3 silver = vec3(.117, .216, .322);
  const float pi = 3.14159265359;
  const float tau = 6.28318530718;
  uniform float weatherTime;
  uniform float night;

  vec3 duskLight(vec3 color) {
    // Keep a little reflected light even in the dark green of the forests.
    float y = max(0., dot(color, vec3(.23, .68, .09)));
    vec3 tone = mix(color, vec3(y), .51)*vec3(.103, .225, .363);
    tone += vec3(.008,.019,.028)*sqrt(y);
    return mix(color, tone + vec3(.0016,.0031,.0055), night);
  }

  vec3 airLight(vec3 dir) {
    float facing = clamp(dot(dir, sun), 0., 1.);
    float forward = pow(facing, 8.);
    return silver * (.78 + .19 * facing)
      + beam * (.039 * facing + .27 * forward + .87 * pow(facing, 62.));
  }

  // Beer attenuation integrated over an exponentially thinning atmosphere.
  // Sample the whole column to keep high ridges clear during a climb.
  float opticalDepth(float altitude, float reach) {
    float h = clamp(cameraPosition.y, -290., 560.);
    float difference = (h - clamp(altitude,-290.,650.)) * .00325;
    float column = abs(difference)<.02 ? 1.+.5*difference : (exp(difference)-1.)/difference;
    return reach * (.000493 * exp(-h*.00325) * column + .000042);
  }

  vec3 aerialPerspective(vec3 color, vec3 world) {
    vec3 view = world - cameraPosition;
    float reach = max(length(view), 1.);
    vec3 ray = view / reach;
    float depth = opticalDepth(world.y, reach);
    // Blue light penetrates the valley shade. Denser cold air pools above
    // the river, giving way to a warm inversion in the high passes.
    float floorAir = 1.-smoothstep(-297.,67.,world.y);
    depth += floorAir * .00056 * max(0., reach-104.);
    vec3 light = airLight(ray) * mix(vec3(1.), vec3(.55,.75,.80), floorAir);
    vec3 transmittance = exp(-depth*vec3(.91,.99,1.09));
    vec3 daylight = mix(light, color, transmittance);
    if(night<=0.) return daylight;
    float forward = max(0.,dot(ray,moonRay));
    vec3 glow=vec3(.058,.114,.176) * (pow(forward,15.) + 1.34*pow(forward,95.));
    vec3 nocturnal = vec3(.031,.063,.107)*(1.-.52*floorAir)+glow;
    vec3 shade = duskLight(color);
    return mix(mix(light, nocturnal, night), shade, transmittance);
  }
`;

export const finish = /* glsl */ `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  // Sub-LSB blue-noise-like interleaved grain limits banding in the haze.
  gl_FragColor.rgb += (fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711,.00584)))) - .5) / 255.;
`;

export const distantVertex = /* glsl */ `
  varying vec3 vWorld;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vWorld = (modelMatrix * vec4(position, 1.)).xyz;
    gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.);
  }
`;

// A stereographic map keeps stars fixed while the cloud deck moves. Smooth
// the footprint in screen pixels so a pan doesn't switch pinpoints on and off.
const moonAndStars = /* glsl */ `
  vec3 starField(vec3 ray) {
    vec2 sampleAt = 131. * ray.xz / (1.14 + max(0., ray.y));
    vec2 cell=floor(sampleAt);
    vec3 seed=fract(vec3(cell.xyx)*vec3(.1031,.11369,.13787));
    seed+=dot(seed,seed.yzx+19.19);
    vec3 dice=fract((seed.xxy+seed.yzz)*seed.zyx);
    vec2 delta=fract(sampleAt)-(.22+.56*dice.xy);
    float width=clamp(length(dFdy(sampleAt)),.035,.21);
    float energy=smoothstep(.927,1.,dice.z);
    float sparkle=.9+.10*sin(weatherTime*(.8+dice.x)+cell.x);
    float spread=.023+.038*energy;
    float size=spread*spread+width*width*.42;
    float power=exp(-dot(delta,delta)/size)*spread*spread/size;
    return mix(vec3(.41,.66,1.),vec3(1.,.84,.60),dice.x)*power*energy*energy*sparkle;
  }

  float lunarDisc(vec3 ray, float separation) {
    const float radius=.035;
    float limit=max(fwidth(separation),.00035);
    if(separation>radius+limit) return 0.;
    vec3 u=normalize(cross(moonRay,vec3(0.,1.,0.)));
    vec3 v=cross(u,moonRay);
    vec2 p=vec2(dot(ray,u),dot(ray,v))/radius;
    vec3 n=vec3(p, sqrt(max(0.,1.-dot(p,p))));
    vec2 uv=p*.194+.09*n.z;
    vec3 rock=textureLod(flow,uv,.9).rgb;
    float basins=textureLod(flow,.48*uv+.27,.78).r;
    float relief=textureLod(flow,2.07*uv,.52).b;
    float albedo=.5+.38*smoothstep(.38,.69,basins+.25*(rock.g-.5))+.27*relief;
    float light=dot(n,normalize(vec3(.91,.29,.38)));
    float earthshine=.029+.012*n.z;
    float lunar=earthshine+smoothstep(-.03,.19,light)*(.53+.44*max(0.,light));
    return lunar*albedo*(1.-smoothstep(radius-limit,radius+limit,separation));
  }
`;

export function sky(weatherTime: { value: number }, clouds: Texture, flow: Texture) {
  clouds.wrapS = RepeatWrapping;
  const material = new ShaderMaterial({
    side: BackSide,
    depthWrite: false,
    uniforms: { weatherTime, clouds: { value: clouds }, flow: { value: flow } },
    vertexShader: /* glsl */ `
      varying vec3 vRay;
      void main() {
        vRay = position;
        gl_Position = (projectionMatrix * vec4(mat3(viewMatrix) * position, 1.)).xyww;
      }
    `,
    fragmentShader: /* glsl */ `
      ${atmosphere}
      uniform sampler2D clouds;
      uniform sampler2D flow;
      varying vec3 vRay;
      ${moonAndStars}

      void main() {
        vec3 ray = normalize(vRay);
        float elevation = max(ray.y, 0.);
        float facing = clamp(dot(ray, sun), 0., 1.);
        float horizon = exp(-4.3 * elevation);
        float sunRadius = length(sun-ray);
        float dusk = exp(-sunRadius*2.58);
        vec3 clear = mix(vec3(.012,.064,.146), vec3(.331,.477,.623), horizon);
        clear += vec3(.005,.027,.053) * (1. - elevation);
        clear += beam * (.48 * exp(-elevation*7.9) + .39*dusk + .43*pow(facing,30.));

        // Wind shears the lower cloud layer. A much higher, slower veil is
        // traced against a horizontal plane and lit on its sunward edge.
        vec2 wind = vec2(.67,-.38) * sin(weatherTime*.0021);
        vec3 s = normalize(ray - vec3(wind.x, 0., wind.y) * (.115 + elevation));
        vec2 vault = vec2(.5 + atan(s.x, -s.z) / tau, asin(clamp(s.y,0.,1.)) * 2. / pi);
        vec2 dx = dFdx(vault), dy = dFdy(vault);
        dx.x -= floor(dx.x + .5);
        dy.x -= floor(dy.x + .5);
        vec2 uv=.22*ray.xz/(.096+elevation);
        vec3 curl=texture2D(flow,uv*.49-weatherTime*.00021).rgb;
        vec3 ice=texture2D(flow,(uv+curl.rb*.11)*vec2(.86,2.16)-wind*.2).rgb;
        float cirrus=smoothstep(.42,.84,.6*ice.r+.25*ice.g+.15*curl.g);
        float cover=smoothstep(.02,.105,elevation);
        clear=mix(clear,vec3(.42,.48,.56)+beam*dusk, .25*cirrus*cover);

        vec3 bank=textureGrad(clouds,vault + (curl.rb-.5)*.0017, dx,dy).rgb;
        float optical=clamp(bank.b+(ice.g-.5)*.24*bank.b*(1.-bank.b),0.,1.);
        float thickness=optical*cover;
        float edge=pow(1.-optical,2.)*bank.g;
        float backlight=pow(facing,16.);
        vec3 storm=vec3(.061,.12,.217)*bank.g*(.74+.57*ice.b);
        vec3 warmth=vec3(1.81,.771,.284)*bank.r*(1.1+1.32*backlight);
        warmth+=vec3(.83,.32,.126)*(edge*1.54+.38*optical*bank.g)*backlight;
        vec3 volume=mix(storm+warmth,clear*bank.b,horizon*.55);
        vec3 radiance=clear*(1.-thickness)+cover*volume;
        float transmission = 1.-.88*thickness;
        float aureole=3.21*exp(-sunRadius*11.) + 7.*exp(-sunRadius*61.);
        radiance+=vec3(1.,.539,.164)*aureole*transmission;
        radiance+=vec3(13.,10.4,6.6)*(1.-smoothstep(.013,.0156,sunRadius))*transmission;

        if(night>.001) {
          float separation=length(moonRay-ray);
          vec3 cobalt=mix(vec3(.0011,.0043,.017), vec3(.048,.119,.176),pow(horizon,1.42));
          float stars=smoothstep(.05,.41,elevation)*(1.-.72*cirrus);
          vec3 blue=cobalt*(1.-thickness)+starField(ray)*stars*(1.-.71*thickness);
          // Clear a gap in the cloud deck under the moon, retaining wisps
          // of cirrus across the terminator and a cold rim on nearby cloud.
          float gap=exp(-separation*5.4);
          float passage=1.-thickness*(.91-.75*gap);
          vec3 moonGlow=vec3(.112,.246,.344)*(gap+1.02*exp(-separation*20.));
          vec3 cloud=vec3(.049,.101,.163)*(.28*bank.g+.88*bank.r+.16*bank.b);
          blue+=cloud*cover*(.64+.84*gap)+moonGlow*passage;
          blue+=vec3(1.01,1.22,1.44)*lunarDisc(ray,separation)*passage;
          blue+=vec3(.162,.074,.042)*exp(-elevation*12.)*(1.-night);
          radiance=mix(radiance,blue,night);
        }
        gl_FragColor = vec4(max(radiance,vec3(0.)), 1.);
        ${finish}
      }
    `
  });
  const vault = new Mesh(new BoxGeometry(2, 2, 2), material);
  vault.name = 'Sun and upper cloud vault';
  vault.frustumCulled = false;
  vault.renderOrder = 900;
  return vault;
}
