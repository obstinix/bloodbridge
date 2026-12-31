import * as THREE from 'three';

/** The middle line of a vessel and a frame along it that does not twist, as a texture the shaders can read. */
export function vessel(points: THREE.Vector3[], samples = 512) {
  const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal');
  curve.arcLengthDivisions = 1200;
  const length = curve.getLength(), data = new Float32Array(samples * 3 * 4), side = new THREE.Vector3(1, 0, 0);
  const at: THREE.Vector3[] = [], along: THREE.Vector3[] = [], sides: THREE.Vector3[] = [];
  for (let i = 0; i < samples; i++) {
    const p = curve.getPointAt(i / (samples - 1)), d = curve.getTangentAt(i / (samples - 1));
    side.addScaledVector(d, -side.dot(d)).normalize();
    at.push(p); along.push(d); sides.push(side.clone());
    [p, d, side].forEach((v, row) => data.set([v.x, v.y, v.z, 0], (row * samples + i) * 4));
  }
  const map = new THREE.DataTexture(data, samples, 3, THREE.RGBAFormat, THREE.FloatType);
  map.needsUpdate = true;
  /** A place in the world, from a distance along the vessel and a place across it. */
  const place = (t: number, x = 0, y = 0) => { const i = Math.round(Math.min(1, Math.max(0, t)) * (samples - 1)); return at[i].clone().addScaledVector(sides[i], x).add(along[i].clone().cross(sides[i]).multiplyScalar(y)); };
  return { map, length, place };
}
