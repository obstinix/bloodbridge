import * as THREE from 'three';

/** The middle line of a vessel and a frame along it that does not twist, as a texture the shaders can read. */
export function vessel(points: THREE.Vector3[], first = new THREE.Vector3(1, 0, 0), samples = 512) {
  const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal');
  curve.arcLengthDivisions = 1200;
  const length = curve.getLength(), data = new Float32Array(samples * 3 * 4), side = first.clone();
  const at: THREE.Vector3[] = [], along: THREE.Vector3[] = [], sides: THREE.Vector3[] = [];
  for (let i = 0; i < samples; i++) {
    const p = curve.getPointAt(i / (samples - 1)), d = curve.getTangentAt(i / (samples - 1));
    side.addScaledVector(d, -side.dot(d)).normalize();
    at.push(p); along.push(d); sides.push(side.clone());
    [p, d, side].forEach((v, row) => data.set([v.x, v.y, v.z, 0], (row * samples + i) * 4));
  }
  const map = new THREE.DataTexture(data, samples, 3, THREE.RGBAFormat, THREE.FloatType);
  map.needsUpdate = true;
  /** A place in the world, from a distance along the vessel (0 to 1) and a place across it. */
  const place = (t: number, x = 0, y = 0) => { const i = Math.round(Math.min(1, Math.max(0, t)) * (samples - 1)); return at[i].clone().addScaledVector(sides[i], x).add(along[i].clone().cross(sides[i]).multiplyScalar(y)); };
  return { map, length, place, data, samples };
}
export type Vessel = ReturnType<typeof vessel>;

/** What every shader needs to know about the vessels of one world. */
export const vesselUniforms = (v: Vessel, start: number, radii: number[]) => ({
  uPath: { value: v.map }, uStart: { value: start }, uLength: { value: v.length }, uPulse: { value: 0 }, uArch: { value: 0 }, uGone: { value: 0 }, uHero: { value: -1 },
  uOff: { value: Array.from({ length: 8 }, () => new THREE.Vector3()) }, uAway: { value: new THREE.Vector3() }, uRad: { value: Array.from({ length: 8 }, (_, i) => radii[i] ?? 1) }, uSeal: { value: new THREE.Vector4(1e6, 1e6 + 1, 0, 0) }, uDent: { value: new THREE.Vector4(1e6, 0, 0, 1) },
});
