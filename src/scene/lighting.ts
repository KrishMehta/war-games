import { Color, MathUtils, Object3D, Vector3, type DirectionalLight, type HemisphereLight, type Scene } from 'three';

import { moonlight, sunlight } from '../world/light';

// The opening in the cloud shifts from side to side in the supplied
// portraits. Per sitter, set the direction and strength of direct sunlight,
// the light from the opposite sky, and the diffuse light in the valley.
// These are actual scene lights, fixed in place as the rider turns.
const portraitLight = [
  // Sun x,y,z, power,    sky x, y, power, bounce
  [0.46, 0.21, -0.91, 5.65, -0.29, 0.38, 0.85, 1.67], // Violet
  [-0.63, 0.31, -0.83, 6.19, 0.33, 0.47, 0.74, 1.56], // Rhiannon
  [-0.74, 0.14, -0.67, 6.21, 0.31, 0.45, 0.7, 1.48], // Ridoc
  [0.57, 0.2, -0.88, 5.25, -0.34, 0.58, 0.68, 1.49], // Sawyer
  [0.49, 0.27, -0.9, 4.89, -0.25, 0.52, 0.62, 1.58], // Jack
  [0.48, 0.31, -0.91, 5.96, -0.41, 0.46, 0.84, 1.6], // Dain
  [-0.7, 0.09, -0.73, 6.75, 0.18, 0.34, 0.742, 1.68], // Imogen
  [-0.52, 0.43, -0.87, 5.44, 0.24, 0.45, 0.719, 1.56], // Bodhi
  [-0.638, 0.16, -0.764, 6.21, 0.207, 0.54, 0.778, 1.38], // Xaden
  [-0.76, 0.19, -0.68, 6.52, 0.23, 0.48, 0.674, 1.55], // Garrick
  [-0.78, 0.09, -0.66, 6.47, 0.32, 0.51, 0.75, 1.48] // Liam
] as const;

const daylight = new Color(0xffdb9f), moon = new Color(0xb4dfff);
const dusk = new Color(0x49577b), silver = new Color(0xc4e2ff);
const ambient = new Color(0x89b9ee), earth = new Color(0x45658a);
const wardGlow = new Color(0x62ffe6);
const moonSpin = Math.atan2(moonlight.x, moonlight.z) - Math.atan2(sunlight.x, sunlight.z);

export function stageLight(scene: Scene, sun: DirectionalLight, rim: DirectionalLight, hemi: HemisphereLight) {
  const base = scene.environmentIntensity;
  const key = sunlight.clone();
  const right = new Vector3(), up = new Vector3();
  let last = NaN, phase = NaN, reflected = NaN;

  // Rebuild all lights together when leaving an inspection or the night
  // crossing. Neither the sitter's key nor the night fog should leak out.
  function illuminate(pose: number, darkness: number, veil = 0) {
    if (last === pose && phase === darkness && reflected === veil) return;
    reflected = veil;
    last = pose;
    phase = darkness;
    const night = MathUtils.smoothstep(darkness, .34, 1);
    const lights = portraitLight[pose];
    scene.environmentIntensity = base * (1 - .52 * darkness);
    scene.environmentRotation.y = night * moonSpin;
    scene.fog?.color.setHex(0x9ebbd0).lerp(dusk, darkness);
    hemi.color.setHex(0xc1d9ff).lerp(ambient, darkness);
    hemi.groundColor.setHex(0x977e69).lerp(earth, darkness);
    if (lights) {
      const [sx, sy, sz, s, fx, fy, f, bounce] = lights;
      key.set(sx, sy, sz).normalize().applyAxisAngle(Object3D.DEFAULT_UP, -0.39);
      rim.position.set(fx, fy, 1).applyAxisAngle(Object3D.DEFAULT_UP, -0.39);
      sun.intensity = s;
      sun.color.setHex(0xffcf91);
      rim.intensity = f;
      rim.color.setHex(0xfff6ed);
      hemi.intensity = bounce;
    } else {
      const summit = pose === -2;
      key.copy(sunlight).lerp(moonlight, night).normalize();
      sun.intensity = (summit ? 4.58 : 3.81) * (1 - .29 * darkness);
      sun.color.copy(daylight).lerp(moon, darkness);
      // Sun behind the wing, open sky opposite. A warm bounce at the
      // summit gives way to a silver edge under the moon.
      if (summit) rim.position.set(-1, .51, .51);
      else rim.position.set(-1, .63, .24 + .45 * night);
      rim.color.setHex(summit ? 0xfff0dc : 0xc6e3ff).lerp(silver, darkness);
      rim.intensity = (summit ? 1.94 : 1.21) * (1 - .16 * darkness);
      hemi.intensity = (summit ? 1.46 : 1.55) * (1 - .31 * darkness);
      if (veil > 0) {
        rim.color.lerp(wardGlow, veil);
        rim.intensity += 3.45 * veil;
        hemi.color.lerp(wardGlow, .74 * veil);
        hemi.intensity += 1.23 * veil;
      }
    }
    right.crossVectors(Object3D.DEFAULT_UP, key).normalize();
    up.crossVectors(key, right);
  }

  // Snap in the plane of the shadow, never on the three world axes.
  // Fine relief on stone, plates and reins then stays on the same texels
  // when the camera makes small corrections.
  function track(focus: Vector3) {
    const shadow = sun.shadow;
    const step = (shadow.camera.right - shadow.camera.left) / shadow.mapSize.x;
    const target = sun.target.position.copy(focus);
    const dx = right.dot(focus), dy = up.dot(focus);
    target.addScaledVector(right, Math.round(dx / step) * step - dx);
    target.addScaledVector(up, Math.round(dy / step) * step - dy);
    sun.position.copy(target).addScaledVector(key, 56);
    sun.target.updateMatrixWorld();
  }

  return { illuminate, track };
}
