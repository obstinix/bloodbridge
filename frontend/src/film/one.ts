import * as THREE from 'three';
import { cellFragment, sheet, SHAPE } from './cells';
import { HEAD, LIGHT, NOISE } from './glsl';
import type { Uniforms } from './pass';

const AT = `uniform mat4 uView, uProj; uniform vec3 uEye, uPlace; uniform vec4 uSpin; uniform float uTime, uOneSoft, uOneSize;`;
/** The three markers, each with its own shape as well as its own colour: A a three-sided cone, B a ball, RhD a ring. */
const KINDS = [
  { colour: new THREE.Color('#F0A62E'), make: () => new THREE.ConeGeometry(0.62, 1.25, 3, 1).rotateX(Math.PI / 2).translate(0, 0, 0.95) },
  { colour: new THREE.Color('#2F9FEA'), make: () => new THREE.SphereGeometry(0.52, 14, 10).translate(0, 0, 0.95) },
  { colour: new THREE.Color('#E4F7E2'), make: () => new THREE.TorusGeometry(0.46, 0.2, 8, 16).translate(0, 0, 0.55) },
];

/** The one cell of chapter 2, larger than all others in the picture, with the markers of a blood group standing on it. */
export class One {
  readonly group = new THREE.Group(); readonly u: Uniforms; readonly want = [0, 0, 0]; private readonly marks: THREE.Mesh[] = [];
  constructor(shared: Uniforms, markers = 360) {
    this.u = { ...shared, uPlace: { value: new THREE.Vector3(0, 0, -11) }, uSpin: { value: new THREE.Vector4(0, 0, 0, 1) }, uOneSoft: { value: 0.1 }, uOneSize: { value: 1 } };
    const s = sheet(72, 96), g = new THREE.BufferGeometry(); g.setAttribute('position', s.at); g.setIndex(s.index);
    const body = new THREE.Mesh(g, new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: this.u, side: THREE.DoubleSide, fragmentShader: cellFragment(22, true),
      vertexShader: `${HEAD}${NOISE}${AT} in vec3 position; out vec3 vAt, vSee, vWorld, vNormal; flat out vec4 vKind, vTurn, vMood; out float vDeep; ${SHAPE}
        void main() { kind = 0.0; seed = 0.43; soft = uOneSoft; vec3 p, n, D; surface(position.xy, p, D, n); vWorld = uPlace + turn(uSpin, D) * uOneSize; vNormal = turn(uSpin, n); vAt = p; vSee = turn(vec4(-uSpin.xyz, uSpin.w), normalize(vWorld - uEye)); vKind = vec4(0.0, seed, soft, 1.0); vTurn = uSpin; vMood = vec4(0.0, 1.0, 0.0, 0.0); vec4 e = uView * vec4(vWorld, 1.0); vDeep = -e.z; gl_Position = uProj * e; }` }));
    body.frustumCulled = false; body.renderOrder = 2; this.group.add(body);
    // Evenly spread over the whole membrane, each kind on places of its own
    KINDS.forEach((k, kind) => {
      const geo = new THREE.InstancedBufferGeometry(), shape = k.make(); geo.index = shape.index; geo.setAttribute('position', shape.getAttribute('position')); geo.setAttribute('normal', shape.getAttribute('normal'));
      const at: number[] = []; const n = Math.round(markers / 3); for (let i = 0; i < n; i++) { const z = 1 - (2 * (i + 0.5)) / n; const r = Math.sin(i * 127.1 + kind * 311.7) * 43758.5453, q = Math.sin(i * 269.5 + kind * 183.3) * 43758.5453; at.push(Math.min(0.99, Math.max(0.01, Math.acos(z) / Math.PI + (r - Math.floor(r) - 0.5) * 0.10)), (i * 0.6180339887 + kind * 0.2076 + (q - Math.floor(q) - 0.5) * 0.10 + 1) % 1, (i * 0.7548776662) % 1); }
      geo.setAttribute('spot', new THREE.InstancedBufferAttribute(new Float32Array(at), 3)); geo.instanceCount = at.length / 3;
      const m = new THREE.Mesh(geo, new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { ...this.u, uUp: { value: 0 }, uColour: { value: k.colour } },
        vertexShader: `${HEAD}${NOISE}${AT} in vec3 position, normal, spot; uniform float uUp; out vec3 vWorld, vN; out float vDeep, vUp; ${SHAPE}
          void main() { kind = 0.0; seed = 0.43; soft = uOneSoft; vec3 p, n, D; surface(spot.xy, p, D, n); float up = smoothstep(spot.z * 0.6, spot.z * 0.6 + 0.4, uUp), a = spot.z * 6.28 + 0.25 * sin(uTime * 1.3 + spot.z * 40.0), c = cos(a), s = sin(a); vec3 q = vec3(c * position.x - s * position.y, s * position.x + c * position.y, position.z - 0.28 - (1.0 - up) * 2.0) * (0.0125 + 0.0085 * fract(spot.z * 7.7)); vec3 m = vec3(c * normal.x - s * normal.y, s * normal.x + c * normal.y, normal.z);
            vec3 e1 = normalize(cross(abs(n.z) < 0.9 ? vec3(0, 0, 1) : vec3(0, 1, 0), n)), e2 = cross(n, e1); vec3 l = D + (e1 * q.x + e2 * q.y + n * q.z) * step(0.01, up); vWorld = uPlace + turn(uSpin, l) * uOneSize; vN = turn(uSpin, normalize(e1 * m.x + e2 * m.y + n * m.z)); vUp = up; vec4 e = uView * vec4(vWorld, 1.0); vDeep = -e.z; gl_Position = up < 0.01 ? vec4(2.0, 2.0, 2.0, 1.0) : uProj * e; }`,
        fragmentShader: `${HEAD}${LIGHT} in vec3 vWorld, vN; in float vDeep, vUp; uniform vec3 uEye, uColour; out vec4 o;
          void main() { vec3 n = normalize(vN), v = normalize(uEye - vWorld), L1 = normalize(uLamp - vWorld), L2 = normalize(uLamp2 - vWorld), L3 = normalize(uKey - vWorld); if (dot(n, v) < 0.0) n = -n; float rim = pow(1.0 - max(dot(n, v), 0.0), 2.5);
            vec3 c = uColour * (0.20 + 0.50 * (0.5 + 0.5 * dot(n, L3)) + 0.40 * max(dot(n, L2), 0.0) + 0.30 * max(dot(n, L1), 0.0)) + uColour * rim * 0.45 + vec3(1.0, 0.9, 0.8) * (0.10 * ggx(max(dot(n, normalize(v + L3)), 0.0), 0.35) + 0.07 * ggx(max(dot(n, normalize(v + L2)), 0.0), 0.35)); o = sound(air(c, -v, uEye, vDeep), vDeep); }` }));
      m.frustumCulled = false; m.renderOrder = 2; this.marks.push(m); this.group.add(m);
    });
  }
  /** Which markers stand up: A, B and RhD. They rise and sink in their own time, because a person chose them. */
  step(dt: number) { this.marks.forEach((m, i) => { const u = (m.material as THREE.RawShaderMaterial).uniforms.uUp, d = this.want[i] - u.value; u.value += Math.sign(d) * Math.min(Math.abs(d), dt * 1.5); m.visible = u.value > 0.01; }); }
  dispose() { this.group.children.forEach((c) => { const m = c as THREE.Mesh; m.geometry.dispose(); (m.material as THREE.Material).dispose(); }); }
}
