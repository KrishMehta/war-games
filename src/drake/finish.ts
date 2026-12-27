import type { MeshStandardMaterial } from 'three';

type Tissue = 'hide' | 'horn' | 'sail';

// Use the same texture set for all twelve animals. Their pigment, wear
// and relative tissue thickness are painted into the geometry itself.
const pigment = `
  #include <color_fragment>
  float openScale = smoothstep(.19, .87, sampledDiffuseColor.g);
  vec2 details = resting.xy + vec2(.59, .37) * resting.z;
  vec3 stain = texture2D(map, details * .046).rgb;
  float grain = texture2D(map, details * 1.763).g;
  float occlusion = .535 + stain.g * .478 + .156 * grain;
  occlusion *= .76 + .24 * openScale;
  // Mottled pigment under the scales, a little sooty near the roots.
  occlusion *= mix(.83, 1.18, smoothstep(.22, .81, stain.g * .68 + grain * .32));
  float y = dot(diffuseColor.rgb, vec3(.26, .586, .154));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(y), .124) * occlusion;
  diffuseColor.rgb *= vec3(.981, .971, .974) + .069 * stain;
`;

const relief: Record<Tissue, string> = {
  hide: `
    // The high points have a burnished crown. Wider, softer reflections
    // on the long wing bones and at the wrists keep them from sparkling.
    float finger = smoothstep(1.8, 3.8, abs(resting.x)) * smoothstep(2.6, 3.3, resting.y);
    float limb = smoothstep(.7, 1.42, abs(resting.x)) * (1. - smoothstep(2.6, 3.8, resting.y));
    roughnessFactor = max(roughnessFactor, max(.639 * finger, .486 * limb));
    diffuseColor.rgb *= mix(vec3(.83, .79, .78), vec3(1.06, 1.088, 1.107), openScale);
  `,
  horn: `
    // Long shallow grooves run up the shaft across the growth rings.
    vec2 fibreUv = vMapUv * vec2(2.0, .127) + .009 * vec2(stain.r, grain);
    float fibre = texture2D(map, fibreUv).g;
    diffuseColor.rgb *= .691 + .491 * fibre;
    roughnessFactor += .158 * (.78 - fibre);
  `,
  sail: `
    // Collagen fibres radiate from the wrist. The web is thick and dull
    // near a spar, thinner and more polished across the tension lines.
    vec2 fibreUv = vMapUv * vec2(3., .255);
    fibreUv.x += .13 * sin(3.91 * panelUV.y + panelUV.w) + .022 * stain.g;
    float fibre = texture2D(map, fibreUv).g;
    float rib = min(panelUV.x, 1. - panelUV.x);
    float edge = min(rib * 2.7, 1. - panelUV.y);
    float tissue = smoothstep(.01, .29, panelUV.y) * smoothstep(.003, .11, edge);
    // A pair of thin, branching vessels run from the spar to the web.
    // Integrate their shadows over a pixel, including on a grazing view.
    vec2 uv = panelUV.xy;
    float vessel = 0.;
    for (int i = 0; i < 2; i++) {
      float seed = panelUV.w + float(i) * 5.377;
      float fork = .351 + .127 * cos(seed * 1.747);
      float reach = uv.y - .24 - .12 * sin(seed * 4.33);
      float bend = .028 * sin(19. * reach + seed) + .039 * (grain - .72);
      float stem = uv.x - reach * (1.01 + .371 * sin(seed)) - bend;
      float split = stem + .526 * max(0., reach - fork);
      float w = .008 + .4 * fwidth(stem);
      float width = .0073 * (1. - smoothstep(.04, .57, reach));
      float shadow = 1. - smoothstep(0., w, min(abs(stem), abs(split) * 1.59));
      vessel += shadow * width / w;
      uv.x = 1. - uv.x;
    }
    float flow = saturate(vessel) * tissue;
    float openWeb = panelUV.z * tissue * (.46 + .54 * openScale) * (.51 + .58 * fibre) * (1. - .71 * flow);
    diffuseColor.rgb *= mix(.762, 1.15, tissue) * (.775 + .328 * fibre) * (1. - .345 * flow);
    roughnessFactor = clamp(roughnessFactor + .143 * (.574 - openWeb) + .147 * (.71 - fibre), .46, .86);
  `
};

const glancingLight = `
  #if NUM_DIR_LIGHTS > 0
    vec3 sunRay = directionalLights[0].direction;
    vec3 sun = directionalLights[0].color * .31;
  #else
    vec3 sunRay = vec3(0., 1., 0.);
    vec3 sun = vec3(0.);
  #endif
  vec3 eye = normalize(vViewPosition);
  float silhouette = pow(1. - saturate(dot(normal, eye)), 3.2);
  float skyLight = saturate(dot(normal, mat3(viewMatrix) * vec3(-.61, .75, .21)));
  float rimSun = pow(saturate(dot(normal, sunRay)), 3.);
  float towardSun = saturate(dot(-eye, sunRay));
`;

const scattering = `
  // Soft forward scattering from a sun behind the tissue. The principal
  // light also becomes the moon, so the transmitted hue follows the sky.
  float back = saturate(-dot(nonPerturbedNormal, sunRay));
  float facing = pow(towardSun, 3.);
  float through = (.045 + .98 * back) * (.72 + facing * 2.19) + .177 * facing;
  vec3 blood = mix(vec3(.011, .003, .002), vec3(.042, .017, .007), saturate(sun.r - sun.b));
  vec3 transmitted = diffuseColor.rgb * vec3(1.136, .796, .673) + blood;
  outgoingLight += transmitted * sun * through * openWeb / (1. + .92 * y);
  // Skylight also reaches the shaded side of the web.
  outgoingLight += vec3(.013, .019, .033) * openWeb * (.38 + .61 * sun.g);
`;

const distance = `
  // A little mountain haze separates the far patrol from the closer passes.
  float mist = smoothstep(73., 257., length(vViewPosition));
  vec3 veil = mix(vec3(.137, .168, .225), vec3(.528, .41, .334), pow(towardSun, 6.));
  outgoingLight = mix(outgoingLight, veil, .372 * mist);
  #include <opaque_fragment>
`;

export function finish(mat: MeshStandardMaterial, part: Tissue, detailed: boolean) {
  const sail = part === 'sail' && detailed;
  const panel = sail ? 'varying vec4 panelUV;' : '';
  const common = `varying vec3 resting; ${panel}\n`;
  mat.customProgramCacheKey = () => part + (detailed ? '-close' : '-flight');
  mat.onBeforeCompile = shader => {
    shader.vertexShader = common + (sail ? 'attribute vec4 panel;\n' : '') +
      shader.vertexShader.replace('#include <begin_vertex>', `
        #include <begin_vertex>
        resting = position;
        ${sail ? 'panelUV = panel;' : ''}
      `);
    shader.fragmentShader = common + shader.fragmentShader
      .replace('#include <color_fragment>', pigment)
      .replace('#include <roughnessmap_fragment>', `
        #include <roughnessmap_fragment>
        roughnessFactor = clamp(roughnessFactor + .25 * (.71 - openScale) + .128 * (.66 - grain), .283, .88);
        ${detailed ? relief[part] : ''}
      `)
      .replace('#include <normal_fragment_maps>', `
        #include <normal_fragment_maps>
        ${detailed && part !== 'hide' ? `
          vec3 cords = texture2D(normalMap, fibreUv).xyz * 2. - 1.;
          normal = normalize(normal + tbn[0] * cords.x * .357 + tbn[1] * cords.y * .066);
        ` : ''}
      `)
      .replace('#include <opaque_fragment>', `
        ${glancingLight}
        ${part === 'hide' && detailed ? 'silhouette *= 1. - .817 * finger;' : ''}
        outgoingLight += silhouette * (.34 + .66 * openScale) *
          (vec3(.046, .068, .099) * skyLight + .356 * sun * rimSun);
        ${sail ? scattering : ''}
        ${distance}
      `);
  };
}
