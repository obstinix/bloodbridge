import * as THREE from 'three';
import { HEAD, LIGHT, NOISE, VESSEL } from './glsl';
import type { Crowd } from './crowd';
import type { Uniforms } from './pass';

/** A sheet of points: how far from the middle of the cell round to the other side (0 to 1), and the angle. */
export function sheet(rows: number, around: number) {
  const at: number[] = [], index: number[] = [];
  for (let i = 0; i <= rows; i++) for (let a = 0; a < around; a++) at.push(i / rows, a / around, 0);
  for (let i = 0; i < rows; i++) for (let a = 0; a < around; a++) {
    const p = i * around + a, q = i * around + (a + 1) % around, r = p + around, s = q + around;
    if (i) index.push(p, r, q); if (i < rows - 1) index.push(q, r, s);
  }
  return { at: new THREE.Float32BufferAttribute(at, 3), index };
}

/** The shape of a red cell and what bends it. The one cell of chapter 2 and its markers use the same lines. */
export const SHAPE = /* glsl */ `
vec3 turn(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
float kind = 0.0, seed = 0.0, soft = 0.0;
void base(vec2 at, out vec3 p, out vec3 n) {
  float m = at.x * 3.14159265, f = at.y * 6.2831853, q = sin(m) * sin(m), z = 0.05 * cos(m) * (0.81 + 7.83 * q - 4.39 * q * q), dz = -0.05 * sin(m) * (0.81 + 7.83 * q - 4.39 * q * q) + 0.05 * cos(m) * (15.66 * sin(m) * cos(m) - 17.56 * q * sin(m) * cos(m)); vec2 k = vec2(cos(f), sin(f));
  if (kind > 2.5) { bool rod = fract(seed * 5.7) > 0.45; n = vec3(k * sin(m), cos(m)); p = n * (rod ? 0.066 : 0.090); if (rod) p.z += sign(p.z) * 0.13; }
  else if (kind > 1.5) { n = vec3(k * sin(m), cos(m)); p = n * 0.66; } else if (kind > 0.5) { p = vec3(k * sin(m) * 0.125, cos(m) * 0.05); n = normalize(vec3(k * sin(m) * 0.05, cos(m) * 0.125)); }
  else { p = vec3(k * 0.391 * sin(m), z); n = normalize(vec3(k * -dz, 0.391 * cos(m)) + vec3(0.0, 0.0, 1e-5)); }
}
// Bends, folds and slight unevenness. A red cell is a bag, not a disc
vec3 deform(vec3 p) {
  if (kind > 2.5) return p;
  if (kind > 1.5) { vec3 n = normalize(p); return p + n * (0.07 * noise(n * 3.0 + uTime * 0.12) + 0.045 * abs(noise(n * 9.0)) + 0.022 * abs(noise(n * 21.0))); }
  if (kind > 0.5) return p * (1.0 + 0.25 * noise(p * 14.0 + seed * 9.0));
  float a = atan(p.y, p.x + 1e-6), x = p.x / 0.391, y = p.y / 0.391;
  p.z += (soft * x * x + (seed - 0.5) * 0.22 * x * y + 0.06 * noise(vec3(p.xy * 5.0, seed * 20.0 + uTime * 0.3))) * 0.391 * 0.55;
  float s = 1.0 + 0.055 * sin(a * 2.0 + seed * 20.0) + 0.012 * sin(a * 3.0 + seed * 50.0); return vec3(p.xy * s, p.z);
}
void surface(vec2 at, out vec3 flat_, out vec3 p, out vec3 n) {
  base(at, flat_, n); vec3 e1 = normalize(abs(n.z) < 0.9 ? cross(n, vec3(0, 0, 1)) : cross(n, vec3(0, 1, 0))), e2 = cross(n, e1); p = deform(flat_); float h = 0.012; n = normalize(cross(deform(flat_ + e1 * h) - p, deform(flat_ + e2 * h) - p));
}`;

const OUT = `out vec3 vAt, vSee, vWorld, vNormal; flat out vec4 vKind, vTurn, vMood; out float vDeep;`;

const vertex = (n: number) => `${HEAD}${NOISE}${VESSEL}
in vec3 position; in float id; uniform sampler2D uPos, uVel, uTurn, uBloom; uniform mat4 uView, uProj; uniform vec3 uEye; uniform float uTime, uEnds[8], uFront, uAwayFade, uSpoiled, uLight[8]; uniform vec3 uSick; uniform vec4 uExtra, uTouch, uBloomAt; uniform vec2 uScan; ${OUT}
${SHAPE}
void main() {
  ivec2 t = ivec2(int(id) % ${n}, int(id) / ${n}); vec4 P = texelFetch(uPos, t, 0), V = texelFetch(uVel, t, 0), Q = texelFetch(uTurn, t, 0); int code = int(V.w + 0.5), lane = code / 8;
  kind = float(code % 8); seed = P.w; vec3 c, d, a, b; frame(lane, P.x, c, d, a, b); vec3 w = c + a * P.y + b * P.z; float g = gap(lane, P.x), size = 0.94 + 0.12 * fract(seed * 31.0), dull = 0.0;
  // Who is there: the extra cells come as the vessel opens, bacteria after the touch, and in the gap only those who have set out to cross
  if (id >= uEnds[7]) { float f = fract(seed * 91.7) * 0.8; size *= kind > 2.5 ? smoothstep(0.0, 0.7, uTouch.z - hash(id * 7.7) * 2.6) : smoothstep(f, f + 0.2, uExtra.w); }
  if (lane == uHero) { size *= mix(1.0, uGone > 0.5 ? 1.0 - smoothstep(uFront - 1.5, uFront, P.x) : 1.0 - uAwayFade, g); if (uSeal.z > 0.01) size *= smoothstep(0.10, 0.42, radius(lane, P.x) / uRad[lane]);
    dull = max(texture(uBloom, vec2((P.x - uBloomAt.x) / (uBloomAt.y - uBloomAt.x), P.z / uBloomAt.z * 0.5 + 0.5)).r * (kind > 2.5 ? 0.0 : 1.0), g * uSpoiled * (1.0 - uGone)); if (kind < 2.5 && uSick.z > 0.0) dull = max(dull, uSick.z * smoothstep(uSick.x - 1.6, uSick.x + 0.4, P.x) * (1.0 - smoothstep(uSick.y - 4.0, uSick.y, P.x)) * (1.0 - uGone) * smoothstep(0.16, 0.42, 0.62 - 0.42 * length(P.yz) / uRad[lane] + 0.5 * noise(vec3(P.x * 0.45 - uTime * 0.5, P.yz * 0.6)) + 0.25 * hash(id))); if (kind > 2.5) size *= 1.0 - max(uGone, uAwayFade); }
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0); if (size < 0.02) return;
  soft = mix(-0.30, 0.55, fract(seed * 7.3)) * (0.5 + 0.5 * fract(seed * 13.7)) + 0.10 * sin(uTime * 0.8 + seed * 40.0) + clamp(length(V.yz) * 0.14, 0.0, 0.30);
  vec3 p, n, D; surface(position.xy, p, D, n); vec3 l = turn(Q, D) * size;
  vWorld = w + l; vNormal = turn(Q, n); vAt = p; vSee = turn(vec4(-Q.xyz, Q.w), normalize(vWorld - uEye)); vKind = vec4(kind, seed, soft, size); vTurn = Q;
  vMood = vec4(clamp(dull, 0.0, 1.0), uLight[lane] * (uHero < 0 ? 1.0 : mix(0.42, 1.0, smoothstep(-1.0, 0.75, P.y / uRad[lane]))), lane == uHero ? uScan.y * exp(-(P.x - uScan.x) * (P.x - uScan.x) * 1.4) : 0.0, 0.0);
  vec4 e = uView * vec4(vWorld, 1.0); vDeep = -e.z; gl_Position = uProj * e;
}`;

export const cellFragment = (steps: number, fine = false) => `${HEAD}${NOISE}${LIGHT}
in vec3 vAt, vSee, vWorld, vNormal; flat in vec4 vKind, vTurn, vMood; in float vDeep; uniform vec3 uEye; uniform sampler2D uBehind; uniform vec2 uScreen; uniform mat4 uView; uniform float uTime; out vec4 o;
vec3 back(vec3 v) { vec4 q = vec4(-vTurn.xyz, vTurn.w); return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
float half_(float r) { float q = clamp(r / 0.391, 0.0, 1.0); q *= q; return 0.05 * sqrt(1.0 - q) * (0.81 + 7.83 * q - 4.39 * q * q); }
// How much cell the light has to cross from here in one direction. The dimple is thin, the rim is thick
float cross_(vec3 p, vec3 d) { float most = 0.80, s = most / ${steps}.0, sum = 0.0; for (int i = 0; i < ${steps}; i++) { vec3 q = p + d * s * (float(i) + 0.5); float r = length(q.xy); if (r > 0.391) { if (i > 1) break; else continue; } sum += s * smoothstep(-0.024, 0.024, half_(r) - abs(q.z)); } return sum; }
void main() {
  vec3 n = normalize(vNormal), v = normalize(uEye - vWorld); ${fine ? `{ vec3 q = vAt * 30.0; float e = 0.6; float h = noise(q) + 0.5 * noise(q * 2.7); vec3 g = vec3(noise(q + vec3(e, 0, 0)) - noise(q - vec3(e, 0, 0)), noise(q + vec3(0, e, 0)) - noise(q - vec3(0, e, 0)), noise(q + vec3(0, 0, e)) - noise(q - vec3(0, 0, e))); vec4 T = vTurn; g = g + 2.0 * cross(T.xyz, cross(T.xyz, g) + T.w * g); n = normalize(n - g * 0.035 + 0.008 * h); }` : ''}
  if (dot(n, v) < 0.0) n = normalize(n - v * dot(n, v) * 1.02 + v * 1e-4); float nv = max(dot(n, v), 0.02), kind = vKind.x, seed = vKind.y;
  vec3 L1 = uLamp - vWorld, L2 = uLamp2 - vWorld, L3 = uKey - vWorld; float d1 = length(L1), d2 = length(L2), d3 = length(L3); L1 /= d1; L2 /= d2; L3 /= d3;
  float I1 = uPower.x * 660.0 / (d1 * d1 + 60.0), I2 = uPower.y * 34.0 / (d2 * d2 + 8.0), I3 = uPower.z * 13.0 / (d3 * d3 + 6.0);
  float F = 0.028 + 0.972 * pow(1.0 - nv, 5.0); vec3 R = reflect(-v, n); vec2 at = gl_FragCoord.xy / uScreen;
  float rough = kind > 1.5 ? 0.55 : ${fine ? '0.30' : '0.36'}; vec3 shine = WARM * I1 * 0.05 * ggx(max(dot(n, normalize(v + L1)), 0.0), rough) * max(dot(n, L1), 0.0) + SOFT * I2 * 0.08 * ggx(max(dot(n, normalize(v + L2)), 0.0), rough) * max(dot(n, L2), 0.0) + WHITE * I3 * 0.065 * ggx(max(dot(n, normalize(v + L3)), 0.0), rough) * max(dot(n, L3), 0.0);
  vec2 lean = (uView * vec4(n, 0.0)).xy; vec3 room = textureLod(uBehind, clamp(at + (uView * vec4(R, 0.0)).xy * 0.22, 0.02, 0.98), 3.5).rgb; vec3 col;
  if (kind > 0.5) {
    vec3 skin = kind > 2.5 ? vec3(0.86, 0.84, 0.62) : kind > 1.5 ? vec3(0.86, 0.66, 0.52) : vec3(0.96, 0.62, 0.50); float wrap1 = 0.5 + 0.5 * dot(n, L1), wrap2 = 0.5 + 0.5 * dot(n, L2), wrap3 = max(0.0, 0.35 + 0.65 * dot(n, L3));
    col = skin * (WARM * I1 * (0.10 * wrap1 + 0.20 * pow(1.0 - nv, 2.0)) + SOFT * I2 * 0.22 * wrap2 + WHITE * I3 * 0.42 * wrap3 + vec3(0.10, 0.045, 0.035)) + room * 0.25;
    if (kind > 2.5) col = skin * (0.16 + 0.42 * wrap3 + 0.30 * wrap1 + 0.35 * pow(1.0 - nv, 2.0));
    else if (kind > 1.5) { vec3 p = normalize(vAt); float lobes = max(max(dot(p, normalize(vec3(-0.6, 0.2, 0.5))), dot(p, normalize(vec3(0.5, 0.6, 0.1)))), dot(p, normalize(vec3(0.5, -0.6, 0.4)))); col *= mix(vec3(1.0), vec3(0.62, 0.34, 0.55), smoothstep(0.62, 0.86, lobes) * nv); }
  } else {
    vec3 into = refract(normalize(vSee), back(n), 1.0 / 1.10); if (dot(into, into) < 0.1) into = normalize(vSee); vec3 p = vAt - back(n) * 0.004; float see = cross_(p, into);
    float t1 = cross_(p, back(L1)), t2 = cross_(p, back(L2));
    vec3 soak = ${fine ? 'vec3(2.9, 13.0, 18.0)' : 'vec3(2.0, 11.0, 15.0)'}, T = exp(-soak * see * vKind.w);
    vec3 behind = textureLod(uBehind, clamp(at - lean * 0.09, 0.01, 0.99), 1.2).rgb * 1.05 + WARM * I1 * 0.11 * pow(max(dot(-v, L1), 0.0), 4.0);
    // Light that wandered about inside: strongest where the lamp is behind and the cell is thin
    vec3 flesh = vec3(0.74, 0.012, 0.010), inside = WARM * I1 * (0.42 * exp(-t1 * vec3(2.2, 9.0, 13.0)) * (0.15 + 0.85 * pow(max(dot(-v, L1), 0.0), 2.0)) + 0.05 * max(dot(n, L1), 0.0)) + SOFT * I2 * (0.26 * exp(-t2 * vec3(2.2, 9.0, 13.0)) + 0.16 * max(dot(n, L2), 0.0)) + WHITE * I3 * 0.11 * max(0.0, 0.2 + 0.8 * dot(n, L3)) + 0.040;
    // The rim is where light has furthest to go
    col = behind * T * 0.62 + inside * flesh * mix(1.0, 0.50, smoothstep(0.08, 0.32, see)); col += room * F * 0.30 * (0.25 + 0.75 * max(dot(n, L1), 0.0)) + (vec3(1.0, 0.62, 0.42) * I1 * 1.5 * pow(max(dot(n, L1), 0.0), 1.5) + SOFT * I2 * 1.0 * pow(max(dot(n, L2), 0.0), 1.5)) * pow(1.0 - nv, 3.5) * exp(-vDeep * 0.05 * uAir) * mix(0.24, 1.0, uAir);
    ${fine ? 'col += WARM * I1 * 0.10 * exp(-see * vec3(4.0, 13.0, 19.0)) * vec3(1.0, 0.55, 0.30);' : ''}
    // Spoiled blood goes dull and brown
    float g = dot(col, vec3(0.5, 0.35, 0.15)); col = mix(col, vec3(0.72, 0.40, 0.33) * g * 0.92 + vec3(0.014, 0.007, 0.007), vMood.x * 0.86); shine *= 1.0 - 0.6 * vMood.x;
  }
  col += shine; col = mix(uHaze * 0.8, col, vMood.y); col += (vec3(0.55, 0.80, 1.0) * (0.10 + 0.9 * pow(1.0 - nv, 2.0)) + col * 1.6) * vMood.z; col = air(col, -v, uEye, vDeep); o = sound(col, vDeep);
}`;

const LEVELS = [{ upTo: 3.4, rows: 26, around: 40, steps: 14 }, { upTo: 9, rows: 14, around: 20, steps: 10 }, { upTo: 1e9, rows: 7, around: 10, steps: 7 }];
/** What the cells and the vessels are told about the story. The same object goes to every shader of a world. */
export const moods = () => ({ uFront: { value: 0 }, uAwayFade: { value: 0 }, uSpoiled: { value: 0 }, uLight: { value: new Array<number>(8).fill(1) }, uBloom: { value: null as THREE.Texture | null }, uBloomAt: { value: new THREE.Vector4(0, 1, 1, 0) }, uScan: { value: new THREE.Vector2(0, 0) }, uTouch: { value: new THREE.Vector4(0, 0, -1, 0) }, uSick: { value: new THREE.Vector3(0, 0, 0) } });

/**
 * The crowd drawn as soft bags. The places of the cells are read back a frame or two late, without waiting, only to decide
 * which are in the picture and how carefully each has to be drawn. So every cell goes to the graphics card once at most.
 */
export class Cells {
  readonly group = new THREE.Group(); private readonly meshes: THREE.Mesh<THREE.InstancedBufferGeometry>[] = []; private readonly read: Float32Array; private busy = false; private gone = false; shown = 0; limit = 1; /** Below 1, cells are drawn with fewer points sooner. */ care = 1;
  constructor(private readonly crowd: Crowd, shared: Uniforms, private readonly path: { data: Float32Array; samples: number }) {
    this.read = new Float32Array(crowd.count * 4); const u: Uniforms = { ...crowd.u, ...shared };
    for (const l of LEVELS) {
      const s = sheet(l.rows, l.around), g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', s.at); g.setIndex(s.index);
      g.setAttribute('id', new THREE.InstancedBufferAttribute(new Float32Array(crowd.count), 1).setUsage(THREE.DynamicDrawUsage)); g.instanceCount = 0;
      const mesh = new THREE.Mesh(g, new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: vertex(crowd.size), fragmentShader: cellFragment(l.steps), uniforms: u, side: THREE.DoubleSide }));
      mesh.frustumCulled = false; mesh.renderOrder = 2; this.meshes.push(mesh); this.group.add(mesh);
    }
  }
  /** Asks for the places of the cells. The answer sorts them for the frames that follow. */
  sort(gl: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera, now = false) {
    const t = this.crowd.now, n = this.crowd.size;
    if (now) { const c = gl.getContext() as WebGL2RenderingContext; c.bindBuffer(c.PIXEL_PACK_BUFFER, null); gl.readRenderTargetPixels(t, 0, 0, n, n, this.read, undefined, 0); this.deal(camera); return; }
    if (this.busy) return; this.busy = true;
    gl.readRenderTargetPixelsAsync(t, 0, 0, n, n, this.read, undefined, 0).then(() => { this.busy = false; if (!this.gone) this.deal(camera); }).catch(() => { this.busy = false; });
  }
  private deal(camera: THREE.PerspectiveCamera) {
    const { crowd, read, path: { data, samples }, meshes } = this, u = crowd.u, off = u.uOff.value as THREE.Vector3[], start = u.uStart.value as number, length = u.uLength.value as number, m = camera.matrixWorldInverse.elements, q = camera.projectionMatrix.elements;
    const lists = meshes.map((x) => x.geometry.getAttribute('id') as THREE.InstancedBufferAttribute), counts = [0, 0, 0], hero = u.uHero.value as number, seal = u.uSeal.value as THREE.Vector4, arch = u.uArch.value as number, open = u.uExtra.value.w as number, tan = 1 / q[5], lights = this.lights, first = u.uExtra.value.z as number, touched = (u.uTouch.value as THREE.Vector4).z > 0;
    let lane = 0;
    for (let id = 0; id < crowd.count; id++) {
      const more = id >= crowd.ends[7]; if (more) { if (id >= first ? !touched : open < 0.01) continue; lane = Math.max(0, hero); } else { while (id >= crowd.ends[lane]) lane++; if (this.limit < 1 && (id * 0.6180339) % 1 > this.limit) continue; }
      if (lights && lights[lane] < 0.01) continue;
      const s = read[id * 4], y = read[id * 4 + 1], z = read[id * 4 + 2], k = Math.min(samples - 1, Math.max(0, Math.round(((s - start) / length) * (samples - 1)))) * 4, d = samples * 4 + k, a = samples * 8 + k;
      const dx = data[d], dy = data[d + 1], dz = data[d + 2], ax = data[a], ay = data[a + 1], az = data[a + 2], o = off[lane];
      const X = data[k] + o.x + ax * y + (dy * az - dz * ay) * z, Y = data[k + 1] + o.y + ay * y + (dz * ax - dx * az) * z + (lane === hero && s > seal.x && s < seal.y ? arch * Math.sin(Math.PI * (s - seal.x) / (seal.y - seal.x)) ** 2 : 0), Zz = data[k + 2] + o.z + az * y + (dx * ay - dy * ax) * z;
      const ex = m[0] * X + m[4] * Y + m[8] * Zz + m[12], ey = m[1] * X + m[5] * Y + m[9] * Zz + m[13], deep = -(m[2] * X + m[6] * Y + m[10] * Zz + m[14]);
      if (deep < -0.9) continue; const room = 1.2 + 2.2 / Math.max(0.6, deep) ;
      if (deep > 1.5 && (Math.abs((q[0] * ex - q[8] * deep) / deep) > room || Math.abs((q[5] * ey - q[9] * deep) / deep) > room)) continue;
      const far = deep * tan, l = far < LEVELS[0].upTo * this.care * this.care ? 0 : far < LEVELS[1].upTo * this.care ? 1 : 2; (lists[l].array as Float32Array)[counts[l]++] = id;
    }
    this.shown = counts[0] + counts[1] + counts[2];
    lists.forEach((a, i) => { a.clearUpdateRanges(); a.addUpdateRange(0, counts[i]); a.needsUpdate = true; meshes[i].geometry.instanceCount = counts[i]; meshes[i].visible = counts[i] > 0; });
  }
  lights?: number[];
  dispose() { this.gone = true; this.meshes.forEach((m) => { m.geometry.dispose(); (m.material as THREE.Material).dispose(); }); }
}
