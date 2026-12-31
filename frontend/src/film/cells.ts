import * as THREE from 'three';
import { HEAD, LIGHT, NOISE, VESSEL } from './glsl';
import type { Crowd } from './crowd';
import type { Uniforms } from './pass';

/** A sheet of points: how far from the middle of the cell round to the other side (0 to 1), and the angle. */
function sheet(rows: number, around: number) {
  const at: number[] = [], index: number[] = [];
  for (let i = 0; i <= rows; i++) for (let a = 0; a < around; a++) at.push(i / rows, a / around, 0);
  for (let i = 0; i < rows; i++) for (let a = 0; a < around; a++) {
    const p = i * around + a, q = i * around + (a + 1) % around, r = p + around, s = q + around;
    if (i) index.push(p, r, q); if (i < rows - 1) index.push(q, r, s);
  }
  return { at: new THREE.Float32BufferAttribute(at, 3), index };
}

const vertex = (near: number, far: number, n: number) => `${HEAD}${NOISE}${VESSEL}
in vec3 position; uniform sampler2D uPos, uVel, uTurn; uniform mat4 uView, uProj; uniform vec3 uEye; uniform float uTime, uShown;
out vec3 vAt, vSee, vWorld, vNormal; flat out vec4 vKind; out float vDeep; flat out vec4 vTurn; flat out mat3 vFrame;
vec3 turn(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
float kind = 0.0, seed = 0.0, soft = 0.0;
// Bends, folds and slight unevenness. A red cell is a bag, not a disc
vec3 deform(vec3 p) {
  if (kind > 1.5) { vec3 n = normalize(p); return p + n * (0.07 * noise(n * 3.0 + uTime * 0.12) + 0.045 * abs(noise(n * 9.0)) + 0.022 * abs(noise(n * 21.0))); }
  if (kind > 0.5) return p * (1.0 + 0.25 * noise(p * 14.0 + seed * 9.0));
  float a = atan(p.y, p.x); float x = p.x / 0.391, y = p.y / 0.391;
  p.z += (soft * x * x + (seed - 0.5) * 0.22 * x * y + 0.06 * noise(vec3(p.xy * 5.0, seed * 20.0 + uTime * 0.3))) * 0.391 * 0.55;
  float s = 1.0 + 0.055 * sin(a * 2.0 + seed * 20.0) + 0.012 * sin(a * 3.0 + seed * 50.0); return vec3(p.xy * s, p.z);
}
void main() {
  ivec2 t = ivec2(gl_InstanceID % ${n}, gl_InstanceID / ${n}); vec4 P = texelFetch(uPos, t, 0), V = texelFetch(uVel, t, 0), Q = texelFetch(uTurn, t, 0);
  kind = V.w; seed = P.w; vec3 c, d, a, b; frame(P.x, c, d, a, b); vec3 w = c + a * P.y + b * P.z; float deep = -(uView * vec4(w, 1.0)).z;
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0); if (deep < ${near.toFixed(1)} || deep >= ${far.toFixed(1)} || gl_InstanceID >= int(uShown)) return;
  soft = mix(-0.30, 0.55, fract(seed * 7.3)) * (0.5 + 0.5 * fract(seed * 13.7)) + 0.10 * sin(uTime * 0.8 + seed * 40.0) + clamp(length(V.yz) * 0.14, 0.0, 0.30);
  float m = position.x * 3.14159265, f = position.y * 6.2831853, q = sin(m) * sin(m), z = 0.05 * cos(m) * (0.81 + 7.83 * q - 4.39 * q * q), dz = -0.05 * sin(m) * (0.81 + 7.83 * q - 4.39 * q * q) + 0.05 * cos(m) * (15.66 * sin(m) * cos(m) - 17.56 * q * sin(m) * cos(m));
  vec2 k = vec2(cos(f), sin(f)); vec3 p, n;
  if (kind > 1.5) { n = vec3(k * sin(m), cos(m)); p = n * 0.66; } else if (kind > 0.5) { p = vec3(k * sin(m) * 0.125, cos(m) * 0.05); n = normalize(vec3(k * sin(m) * 0.05, cos(m) * 0.125)); }
  else { p = vec3(k * 0.391 * sin(m), z); n = normalize(vec3(k * -dz, 0.391 * cos(m)) + vec3(0.0, 0.0, 1e-5)); }
  vec3 e1 = normalize(abs(n.z) < 0.9 ? cross(n, vec3(0, 0, 1)) : cross(n, vec3(0, 1, 0))), e2 = cross(n, e1), D = deform(p); float h = 0.012; n = normalize(cross(deform(p + e1 * h) - D, deform(p + e2 * h) - D));
  float size = 0.94 + 0.12 * fract(seed * 31.0); vec4 T = Q; mat3 F = mat3(a, b, d); // the turn is kept in the world
  vec3 l = turn(T, D) * size; vWorld = w + l; vNormal = turn(T, n); vAt = p; vSee = turn(vec4(-T.xyz, T.w), normalize(vWorld - uEye)); vKind = vec4(kind, seed, soft, size); vDeep = deep; vTurn = T;
  gl_Position = uProj * uView * vec4(vWorld, 1.0);
}`;

const fragment = (steps: number) => `${HEAD}${NOISE}${LIGHT}
in vec3 vAt, vSee, vWorld, vNormal; flat in vec4 vKind; in float vDeep; flat in vec4 vTurn; uniform vec3 uEye; uniform sampler2D uBehind; uniform vec2 uScreen; uniform mat4 uView; uniform float uTime; out vec4 o;
vec3 back(vec3 v) { vec4 q = vec4(-vTurn.xyz, vTurn.w); return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
float half_(float r) { float q = clamp(r / 0.391, 0.0, 1.0); q *= q; return 0.05 * sqrt(1.0 - q) * (0.81 + 7.83 * q - 4.39 * q * q); }
// How much cell the light has to cross from here in one direction. The dimple is thin, the rim is thick
float cross_(vec3 p, vec3 d) { float most = 0.80, s = most / ${steps}.0, sum = 0.0; for (int i = 0; i < ${steps}; i++) { vec3 q = p + d * s * (float(i) + 0.5); float r = length(q.xy); if (r > 0.391) { if (i > 1) break; else continue; } sum += s * smoothstep(-0.024, 0.024, half_(r) - abs(q.z)); } return sum; }
void main() {
  vec3 n = normalize(vNormal), v = normalize(uEye - vWorld); if (dot(n, v) < 0.0) n = normalize(n - v * dot(n, v) * 1.02 + v * 1e-4); float nv = max(dot(n, v), 0.02), kind = vKind.x, seed = vKind.y;
  vec3 L1 = uLamp - vWorld, L2 = uLamp2 - vWorld, L3 = uKey - vWorld; float d1 = length(L1), d2 = length(L2), d3 = length(L3); L1 /= d1; L2 /= d2; L3 /= d3;
  float I1 = 660.0 / (d1 * d1 + 60.0), I2 = 34.0 / (d2 * d2 + 8.0), I3 = 13.0 / (d3 * d3 + 6.0);
  float F = 0.028 + 0.972 * pow(1.0 - nv, 5.0); vec3 R = reflect(-v, n); vec2 at = gl_FragCoord.xy / uScreen;
  float rough = kind > 1.5 ? 0.55 : 0.36; vec3 shine = WARM * I1 * 0.05 * ggx(max(dot(n, normalize(v + L1)), 0.0), rough) * max(dot(n, L1), 0.0) + SOFT * I2 * 0.08 * ggx(max(dot(n, normalize(v + L2)), 0.0), rough) * max(dot(n, L2), 0.0) + WHITE * I3 * 0.065 * ggx(max(dot(n, normalize(v + L3)), 0.0), rough) * max(dot(n, L3), 0.0);
  vec2 lean = (uView * vec4(n, 0.0)).xy; vec3 room = textureLod(uBehind, clamp(at + (uView * vec4(R, 0.0)).xy * 0.22, 0.02, 0.98), 4.5).rgb; vec3 col;
  if (kind > 0.5) {
    vec3 skin = kind > 1.5 ? vec3(0.86, 0.66, 0.52) : vec3(0.96, 0.62, 0.50); float wrap1 = 0.5 + 0.5 * dot(n, L1), wrap2 = 0.5 + 0.5 * dot(n, L2), wrap3 = max(0.0, 0.35 + 0.65 * dot(n, L3));
    col = skin * (WARM * I1 * (0.10 * wrap1 + 0.20 * pow(1.0 - nv, 2.0)) + SOFT * I2 * 0.22 * wrap2 + WHITE * I3 * 0.42 * wrap3 + vec3(0.10, 0.045, 0.035)) + room * 0.25;
    if (kind > 1.5) { vec3 p = normalize(vAt); float lobes = max(max(dot(p, normalize(vec3(-0.6, 0.2, 0.5))), dot(p, normalize(vec3(0.5, 0.6, 0.1)))), dot(p, normalize(vec3(0.5, -0.6, 0.4)))); col *= mix(vec3(1.0), vec3(0.62, 0.34, 0.55), smoothstep(0.62, 0.86, lobes) * nv); }
  } else {
    vec3 into = refract(normalize(vSee), back(n), 1.0 / 1.10); if (dot(into, into) < 0.1) into = normalize(vSee); vec3 p = vAt - back(n) * 0.004; float see = cross_(p, into);
    float t1 = cross_(p, back(L1)), t2 = cross_(p, back(L2));
    vec3 soak = vec3(2.0, 11.0, 15.0), T = exp(-soak * see * vKind.w);
    vec3 behind = textureLod(uBehind, clamp(at - lean * 0.09, 0.01, 0.99), 2.2).rgb * 1.05 + WARM * I1 * 0.11 * pow(max(dot(-v, L1), 0.0), 4.0);
    // Light that wandered about inside: strongest where the lamp is behind and the cell is thin
    vec3 flesh = vec3(0.74, 0.012, 0.010), inside = WARM * I1 * (0.42 * exp(-t1 * vec3(2.2, 9.0, 13.0)) * (0.15 + 0.85 * pow(max(dot(-v, L1), 0.0), 2.0)) + 0.05 * max(dot(n, L1), 0.0)) + SOFT * I2 * (0.26 * exp(-t2 * vec3(2.2, 9.0, 13.0)) + 0.16 * max(dot(n, L2), 0.0)) + WHITE * I3 * 0.11 * max(0.0, 0.2 + 0.8 * dot(n, L3)) + 0.040;
    // The rim is where light has furthest to go, and where the membrane turns away and catches the room
    col = behind * T * 0.62 + inside * flesh * mix(1.0, 0.50, smoothstep(0.08, 0.32, see)); col += room * F * 0.30 * (0.25 + 0.75 * max(dot(n, L1), 0.0)) + (vec3(1.0, 0.62, 0.42) * I1 * 1.5 * pow(max(dot(n, L1), 0.0), 1.5) + SOFT * I2 * 1.0 * pow(max(dot(n, L2), 0.0), 1.5)) * pow(1.0 - nv, 3.5) * exp(-vDeep * 0.05);
  }
  col += shine; col = air(col, -v, uEye, vDeep); o = sound(col, vDeep);
}`;

/** The crowd drawn as soft bags: many points and a careful light path close by, fewer of both far away. */
export function cells(crowd: Crowd, shared: Uniforms, detail = 1) {
  const group = new THREE.Group(), u: Uniforms = { ...crowd.u, ...shared };
  for (const [near, far, rows, around, steps] of [[0.9, 9, 30, 44, 14], [9, 22, 14, 20, 12], [22, 200, 8, 10, 8]] as const) {
    const s = sheet(Math.round(rows * detail), Math.round(around * detail)), g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', s.at); g.setIndex(s.index); g.instanceCount = crowd.count;
    const mesh = new THREE.Mesh(g, new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: vertex(near, far, crowd.size), fragmentShader: fragment(steps), uniforms: u, side: THREE.DoubleSide }));
    mesh.frustumCulled = false; group.add(mesh);
  }
  return group;
}
