import { Vector3 } from 'three';

// Unit directions shared by the sky, the key light and the camera.
export const sunlight = new Vector3(0.76, 0.233, -0.54).normalize();
export const moonlight = new Vector3(0.51, 0.139, -0.84).normalize();

const literal = (direction: Vector3) => direction.toArray().map(n => n.toFixed(8)).join(', ');
export const directions = /* glsl */ `
  const vec3 sun = vec3(${literal(sunlight)});
  const vec3 moonRay = vec3(${literal(moonlight)});
`;
