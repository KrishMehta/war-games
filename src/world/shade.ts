import { Matrix4, Vector4, type DepthTexture, type DirectionalLight } from 'three';

import type { Point } from '../sim/course';

// Share the existing rider shadow pass. Its light-space depth follows the
// actual skinned wing fingers, the tail, the rider and their combined bank.
export function valleyLight() {
  const caster = { value: new Vector4(0, 0, 0, 0) };
  const projection = { value: new Matrix4() };
  const silhouette = { value: null as DepthTexture | null };
  return {
    uniforms: { caster, projection, silhouette },
    shade(p: Point, light: DirectionalLight, enabled: boolean) {
      const { camera, map, matrix } = light.shadow;
      const depth = map?.depthTexture;
      const active = enabled && light.castShadow && depth?.compareFunction != null;
      silhouette.value = active ? depth : null;
      projection.value = matrix;
      caster.value.set(p.x, p.y, p.z, active ? 1 / (camera.right - camera.left) : 0);
    }
  };
}

export const passingShade = /* glsl */ `
  uniform vec4 caster;
  uniform mat4 projection;
  uniform highp sampler2DShadow silhouette;

  float wingShadow(vec3 world) {
    if (caster.w == 0.) return 0.;
    vec3 offset = caster.xyz - world;
    float range = dot(offset, sun);
    if (range < -5. || range > 176. || offset.y < -8.) return 0.;
    vec3 p = (projection * vec4(world,1.)).xyz;
    vec2 edge = abs(p.xy - .5);
    float margin = max(edge.x, edge.y);
    if (margin > .498) return 0.;
    // The close shadow frustum ends just behind the mount. Parallel light
    // rays keep their UV beyond it. Compare there against the last depth
    // before the far plane so that untouched sky texels still transmit.
    p.z = min(p.z - .0008, .9999);
    float radius = (.083 + .0064 * max(0., range)) * caster.w;
    float turn = tau * fract(52.982 * fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
    vec2 ring = radius * vec2(cos(turn), sin(turn));
    float lit = 0.;
    for (int i = 0; i < 12; i++) {
      vec2 d = ring * sqrt((float(i)+.5) / 12.);
      lit += texture(silhouette, vec3(p.xy+d, p.z));
      ring = mat2(-.73737,.67549,-.67549,-.73737) * ring;
    }
    float fade = (1. - smoothstep(54.,176.,range)) * (1. - smoothstep(.32,.498,margin));
    return (1. - lit / 12.) * fade * smoothstep(-8.,.5,offset.y);
  }

  vec3 valleyShade(vec3 world, float exposure) {
    float day = 1. - smoothstep(.06,.94,night);
    if (day == 0.) return vec3(1.);
    // Cast a broken deck of clouds along the sun, across the slopes as
    // well as the floor. Higher wisps overtake the heavier bank.
    vec2 footprint = world.xz - world.y * sun.xz / sun.y;
    vec2 uv = mat2(.5792,.8151,.8151,-.5792) * footprint * vec2(.00129,.00061);
    vec2 wind = weatherTime * vec2(.0037,.00435);
    vec3 bank = textureLod(flow, uv - wind, 3.8).rgb;
    float wisp = textureLod(flow, uv*2.03 - wind*2.34 + .085*bank.gb, 3.7).r;
    float cover = smoothstep(.4,.66,.74*bank.r + .26*wisp);
    float cloud = .094 - .366*cover;
    float wing = wingShadow(world) * (.69 - .19*cover);
    return vec3(1.) + day * (.34 + .66*exposure) *
      (cloud*vec3(1.,.88,.64) - wing*vec3(1.,.92,.78));
  }
`;
