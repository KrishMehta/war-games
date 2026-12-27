import * as T from 'three';

import { ease } from '../sim/course';

/** Keep a fixed chart over the blinking surface. The pupil and radiating
 * fibres can look into the turn without pulling the lid or the catchlight. */
export function focusEyes(mesh: T.SkinnedMesh, chart: number[]) {
  const surface = new T.Float32BufferAttribute(chart, 4);
  mesh.geometry.setAttribute('cornea', surface);
  const iris = mesh.geometry.attributes.uv as T.BufferAttribute;
  iris.setUsage(T.DynamicDrawUsage);
  let horizontal = 0, vertical = 0;
  return (t: number, watch: number, bank: number, reach: number) => {
    // Brief saccades separated by a longer, steady fixation.
    const glance = ease((Math.sin(1.37 * t + Math.sin(0.773 * t)) - 0.52) * 6);
    const x = 0.236 * watch + 0.123 * bank + 0.147 * glance * Math.cos(0.75 * t);
    const y = -0.036 * glance - 0.141 * reach - 0.035 * Math.abs(bank);
    if (Math.abs(x - horizontal) + Math.abs(y - vertical) < 0.002) return;
    horizontal = x;
    vertical = y;
    for (let i = 0; i < iris.count; i++) {
      iris.setXY(i, surface.getX(i) - x, surface.getY(i) - y);
    }
    iris.needsUpdate = true;
  };
}

const optics = `
  vec2 at = pupilUV;
  float radius = length(at);
  float angle = radius > .0001 ? atan(at.y, at.x) : 0.;
  float lid = surface.z;
  float young = surface.w;
  float width = mix(.212, .529, young);
  float pupil = length(at / vec2(width, .924)) + abs(at.x) * .328;
  float rim = (.16 + .84 * smoothstep(0., .539, 1. - abs(lid))) * (.16 + .84 * smoothstep(-.58, .47, -lid));

  // Dark limbus, two contraction rings and an irregular radiating fan.
  // Fade fine fibres when the whole eye is only a few pixels across.
  float focus = 1. - smoothstep(.026, .168, fwidth(radius));
  float detail = 19. * angle + 5.3 * radius + 1.06 * cos(angle * 11. - 3.14 * radius);
  float fibre = .862 + .145 * sin(detail) + focus * (.141 * sin(3. * detail - radius * 23.) +
    .115 * cos(97. * angle + detail + 13. * radius));
  float pigment = smoothstep(.845, 1.12, pupil) * (1. - smoothstep(.762, 1.006, radius));
  float ring = .096 * cos(16.2 * radius + .37 * sin(detail)) + .063 * cos(26.3 * radius + 2.41);
  vec3 amber = diffuseColor.rgb * (.386 - .274 * at.y + ring);
  amber *= mix(vec3(1., .764, .713), vec3(1., 1.185, 1.123), smoothstep(.134, .83, radius));
  outgoingLight = vec3(.0043, .0033, .0034) + amber * fibre * pigment * rim;

  // The wet surface reflects the upper sky and a small break in the clouds.
  // Both highlights move as the animal turns under the viewer.
  vec3 sight = normalize(toLens);
  vec3 reflection = reflect(-sight, normalize(lensNormal));
  vec3 world = inverseTransformDirection(reflection, viewMatrix);
  float cloud = smoothstep(.16, .62, world.y + .046 * sin(world.x * 24.));
  float sky = .139 * exp(-20. * pow2(surface.y - .187 + .154 * reflection.x)) * (.53 + .79 * cloud);
  vec2 spark = surface.xy + vec2(.235, -.046) + .153 * (reflection.xy - vec2(.14, .48));
  float specular = 2.42 * exp(-dot(spark * vec2(191., 324.), spark));
  vec2 lower = surface.xy - vec2(.219, -.413) + .123 * reflection.xy;
  float bounce = .22 * exp(-dot(lower * vec2(291., 547.), lower));
  float water = exp(-pow2((lid + .893) * 24.)) * max(0., .041 - .029 * abs(at.x));
  outgoingLight += vec3(.61, .77, 1.) * (rim * (sky + .024 * cloud + bounce) + water) +
    vec3(1.17, 1.075, .965) * specular * sqrt(rim);
`;

export function glaze(mat: T.MeshBasicMaterial) {
  const common = `
    varying vec4 surface;
    varying vec2 pupilUV;
    varying vec3 toLens;
    varying vec3 lensNormal;
  `;
  mat.customProgramCacheKey = () => 'dragon-eye';
  mat.onBeforeCompile = shader => {
    shader.vertexShader = common + 'attribute vec4 cornea;\n' + shader.vertexShader.replace(
      '#include <project_vertex>', `
        #include <project_vertex>
        surface = cornea;
        pupilUV = uv;
        toLens = -mvPosition.xyz;
        lensNormal = transformedNormal;
      `
    );
    shader.fragmentShader = common + shader.fragmentShader.replace(
      '#include <opaque_fragment>', optics + '\n#include <opaque_fragment>'
    );
  };
}
