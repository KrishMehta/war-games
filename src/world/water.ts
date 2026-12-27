import { atmosphere, finish } from './atmosphere';
import { passingShade } from './shade';

// The lake and river use the same optical model. The river supplies a
// tangent per vertex. On the lake only the wind drives the waves.
export const waterVertex = /* glsl */ `
  attribute vec3 current;
  varying vec3 vWorld, vCurrent;
  varying float vDepth;
  void main() {
    vWorld = (modelMatrix * vec4(position,1.)).xyz;
    vCurrent = current;
    vDepth = uv.x;
    gl_Position = projectionMatrix * viewMatrix * vec4(vWorld,1.);
  }
`;

export const waterFragment = /* glsl */ `
  ${atmosphere}
  varying vec3 vWorld, vCurrent;
  varying float vDepth;
  uniform sampler2D flow;
  uniform sampler2D canopy;
  ${passingShade}

  // Compare each reflected ray with the actual terrain and pine crowns.
  // The waves move the reflected skyline in world space, even when the
  // coast is behind the camera. No mirrored copy of the scene is drawn.
  vec2 skyline(vec3 ray, float lake) {
    if (ray.y > .82) return vec2(1.);
    float bounce = 0.;
    float clear = 1.;
    float reach = 5.;
    for (int i=0; i<10; i++) {
      vec2 heights = textureLod(canopy,.5+(vWorld.xz+ray.xz*reach)/2048.,0.).rg;
      float y = mix(heights.r,heights.g,lake)*637.5 - 300.;
      float angle = (y-vWorld.y-reach*ray.y)/max(reach,21.);
      float blocked = smoothstep(-.043,.046,angle);
      bounce += clear * blocked * (.18+.82*smoothstep(12.,335.,reach));
      clear *= 1.-blocked;
      reach *= 1.72;
    }
    return vec2(mix(clear,1.,smoothstep(.63,.82,ray.y)),bounce/max(.001,1.-clear));
  }

  void main() {
    float lake = step(-210.,vWorld.y);
    vec3 v = normalize(cameraPosition-vWorld);
    vec2 p = vWorld.xz;
    vec2 velocity = vCurrent.xy;
    // Two advection intervals let the current turn through bends without
    // accumulating distortion. Wind ripples travel across the long swell.
    vec2 phase = fract(vec2(.0,.5)+weatherTime*.158);
    vec2 drift = vec2(-.0063,.0037)*weatherTime;
    vec2 a = p*.014-velocity*phase.x*.235;
    vec2 b = p*.014-velocity*phase.y*.235;
    float blend = abs(phase.x*2.-1.);
    vec3 eddy = mix(texture2D(flow,a+drift).rgb,texture2D(flow,b+drift).rgb,blend);
    vec2 crosswind = mat2(.83,.56,-.56,.83)*p;
    vec2 swell = crosswind*vec2(.006,.025)+drift.yx-.026*eddy.rb;
    vec3 wind = texture2D(flow,swell).rgb;
    vec3 ripple = texture2D(flow,swell*vec2(4.4,5.6)-.019*wind.gb-drift,-.64).rgb;
    float phaseY = dot(p,vec2(.83,1.92)) + 1.7*weatherTime;
    float waves = sin(phaseY + 3.5*eddy.r + 4.*wind.g) * (1.-smoothstep(.7,3.,fwidth(phaseY)));
    vec2 slope = .147*(wind.rg-.5) + .205*(ripple.gb-.5) + .061*(eddy.rb-.5);
    slope += vec2(.021,.044)*waves;
    vec3 normal = normalize(vec3(slope.x,1.,slope.y));
    vec3 ray = reflect(-v,normal);

    float depth = max(.0,vDepth + .64*(eddy.g-.5) + .45*(wind.r-.5));
    float deep = smoothstep(.01,7.,depth*(.57+.79*eddy.g+.42*wind.b));
    float turbidity = .71 + .67*eddy.r + .25*(wind.b-.5);
    vec3 silt = mix(vec3(.049,.171,.149),vec3(.016,.084,.103),deep);
    silt *= turbidity * (.8+.37*vCurrent.z+.37*night);
    silt *= .94+(1.-deep)*.63*(ripple.g-.5)+.21*(wind.b-.5);
    vec2 horizon = skyline(ray,lake);
    float visible = horizon.x;
    vec3 slopeColor = vec3(.073,.108,.153)*horizon.y*(.26+.97*wind.g+.56*eddy.b);
    float lunar = clamp(dot(ray,moonRay),0.,1.);
    vec3 reflectedSky = mix(airLight(ray),silver*(1.+1.6*pow(lunar,21.)),night);
    vec3 skyColor = reflectedSky*(.64+.68*wind.r+.35*(ripple.r-.5));
    float grazes = clamp(1.-dot(v,normal),0.,1.);
    float fresnel = .096 + .88*pow(grazes,3.1);
    vec3 color = mix(silt,mix(slopeColor,skyColor,visible),fresnel);
    color *= .62+.38*smoothstep(.12,2.7,depth);
    // Small backlit wave crests separate the runnels at flight altitude.
    float crest = smoothstep(.096,.155,slope.x*.82+slope.y*.58);
    color += vec3(.044,.062,.076)*crest*(.38+visible);

    // Moon and sun occupy the same bearings as on the celestial vault.
    float dayGlint = pow(max(0.,dot(ray,sun)),489.);
    float moonGlint = pow(lunar,752.);
    color += visible * mix(beam*dayGlint*3.,vec3(.71,.86,1.)*moonGlint*.62,night);

    // Shore wash and the aerated pools at the foot of the three falls.
    float froth = smoothstep(.44,.79,.51*ripple.r+.39*wind.g+.16*eddy.r);
    float rim = (1.-smoothstep(.025,.93,depth)) * (.12+.62*froth);
    float fall = min(distance(p,vec2(50.,-150.)),min(distance(p,vec2(313.,-206.)),distance(p,vec2(147.,276.))));
    float pool = (1.-lake)*(1.-smoothstep(4.,22.,fall + 8.*(eddy.g-.5)));
    float rapid = smoothstep(.74,.91,.53*eddy.g+.31*wind.r+.22*ripple.b)*(1.-lake);
    color += vec3(.19,.29,.29)*(rim + pool*(.34+froth)+.43*rapid);
    color *= valleyShade(vWorld,vCurrent.z);
    gl_FragColor = vec4(aerialPerspective(color,vWorld),1.);
    ${finish}
  }
`;
