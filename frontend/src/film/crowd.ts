import * as THREE from 'three';
import { HEAD, NOISE, VESSEL } from './glsl';
import { Pair, Pass, target, type Uniforms } from './pass';

const CELL = 0.62;
export interface Lane { from: number; to: number; count: number }

/**
 * The cells: where each one is, how it moves and how it is turned, all held in textures. Each follows the flow, keeps its
 * distance from the others, stays off the wall and is carried by whatever the pointer stirs up. `lanes` are the vessels.
 * The last `extra` cells wait until the chosen vessel opens, and the last `germs` after them until it is touched.
 */
export class Crowd {
  readonly size: number; readonly count: number; readonly positions: THREE.WebGLRenderTarget[] = [];
  private readonly state: Pair; private readonly grid: THREE.WebGLRenderTarget; private readonly step1: Pass; private readonly empty = new Pass('out vec4 o; void main() { o = vec4(0.0, 0.0, 0.0, -1.0); }', {});
  private readonly points: THREE.Points; private readonly scene = new THREE.Scene(); private readonly camera = new THREE.Camera();
  readonly u: Uniforms; readonly ends = new Array<number>(8).fill(0);

  constructor(readonly lanes: Lane[], vessel: Uniforms, wide: number, readonly extra: Lane = { from: 0, to: 1, count: 0 }, readonly germs = 0) {
    const across = Math.ceil((wide * 2.3) / CELL) + 1, base = lanes.reduce((n, l) => n + l.count, 0), n = this.size = Math.ceil(Math.sqrt(base + extra.count + germs)); this.count = n * n;
    const longest = Math.max(...lanes.map((l) => l.to - l.from), extra.count ? extra.to - Math.min(extra.from, lanes[0].from) : 0), long = Math.ceil(longest / CELL) + 2, width = long * Math.min(4, lanes.length), rows = Math.ceil(lanes.length / 4) * across * across;
    const opts = { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter } as const;
    this.state = new Pair(target(n, n, { ...opts, count: 3 }), target(n, n, { ...opts, count: 3 })); this.grid = target(width, rows, opts);
    let sum = 0; lanes.forEach((l, i) => { sum += l.count; this.ends[i] = sum; }); for (let i = lanes.length; i < 8; i++) this.ends[i] = sum;
    const spans = Array.from({ length: 8 }, (_, i) => new THREE.Vector2(lanes[i]?.from ?? 0, lanes[i]?.to ?? 1));
    this.u = { ...vessel, uPos: { value: null }, uVel: { value: null }, uTurn: { value: null }, uGrid: { value: this.grid.texture }, uSpans: { value: spans }, uExtra: { value: new THREE.Vector4(extra.from, extra.to, this.count - germs, 0) }, uEnds: { value: this.ends }, uDt: { value: 0 }, uTime: { value: 0 }, uDrift: { value: 0 }, uSpeed: { value: 2.3 }, uGap: { value: 0.75 }, uStir: { value: null }, uStirK: { value: 1 }, uView: { value: new THREE.Matrix4() }, uProj: { value: new THREE.Matrix4() }, uEye: { value: new THREE.Vector3() }, uClear: { value: 0 }, uBody: { value: 2.3 }, uKeep: { value: new THREE.Vector4(0, 0, 0, 0) }, uTouch: { value: new THREE.Vector4(0, 0, -1, 0) }, uFirst: { value: 1 } };
    // Each vessel has its own block in the grid, and in it every row is one place across
    const HOME = /* glsl */ `
      uniform vec2 uSpans[8]; uniform vec4 uExtra; uniform float uEnds[8]; const int LONG = ${long}, ACROSS = ${across}; const float LOW = ${(-across * CELL / 2).toFixed(4)};
      ivec3 cellOf(int lane, vec3 p, float from) { return ivec3(floor((p - vec3(from, LOW, LOW)) / ${CELL})); }
      ivec2 spot(int lane, ivec3 g) { return ivec2(g.x + (lane % 4) * LONG, g.y + g.z * ACROSS + (lane / 4) * ACROSS * ACROSS); }
      bool inside(ivec3 g) { return all(greaterThanEqual(g, ivec3(0))) && all(lessThan(g, ivec3(LONG, ACROSS, ACROSS))); }`;
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.count * 3), 3));
    this.points = new THREE.Points(geo, new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: this.u, depthTest: false, depthWrite: false,
      vertexShader: `${HEAD}${HOME} uniform sampler2D uPos, uVel; uniform int uHero; out vec4 v; void main() { ivec2 t = ivec2(gl_VertexID % ${n}, gl_VertexID / ${n}); vec3 p = texelFetch(uPos, t, 0).xyz; float w = texelFetch(uVel, t, 0).w; int lane = int(w) / 8; bool germ = int(w) % 8 == 3; v = vec4(p, float(gl_VertexID));
        ivec3 g = cellOf(lane, p, lane == uHero ? min(uSpans[lane].x, uExtra.x) : uSpans[lane].x); gl_PointSize = 1.0; vec2 at = (vec2(spot(lane, g)) + 0.5) / vec2(${width}.0, ${rows}.0) * 2.0 - 1.0; gl_Position = germ || !inside(g) || (float(gl_VertexID) >= uEnds[7] && uExtra.w < 0.02) ? vec4(2.0, 2.0, 0.0, 1.0) : vec4(at, 0.0, 1.0); }`,
      fragmentShader: `${HEAD} in vec4 v; out vec4 o; void main() { o = v; }` }));
    this.points.frustumCulled = false; this.scene.add(this.points);
    this.step1 = new Pass(`${NOISE}${VESSEL}${HOME}
      uniform sampler2D uPos, uVel, uTurn, uGrid, uStir; uniform float uDt, uTime, uDrift, uSpeed, uGap, uClear, uFirst, uBody, uStirK; uniform vec4 uKeep, uTouch; uniform mat4 uView, uProj; uniform vec3 uEye;
      layout(location = 0) out vec4 oPos; layout(location = 1) out vec4 oVel; layout(location = 2) out vec4 oTurn;
      vec4 mul(vec4 a, vec4 b) { return vec4(a.w * b.xyz + b.w * a.xyz + cross(a.xyz, b.xyz), a.w * b.w - dot(a.xyz, b.xyz)); }
      void main() {
        ivec2 me = ivec2(gl_FragCoord.xy); float id = float(me.x + me.y * ${n}), seed = hash(id + 0.5); bool more = id >= uEnds[7], germ = id >= uExtra.z;
        int lane = 0; for (int i = 0; i < 7; i++) if (id >= uEnds[i]) lane = i + 1; if (more) lane = max(uHero, 0); lane = min(lane, 7);
        float kind = germ ? 3.0 : uHero < 0 && id < 2.0 ? 2.0 : hash(id * 1.7 + 9.0) < 0.055 ? 1.0 : 0.0; // white cell, platelet, red cell, and bacteria after a touch
        vec2 span = more ? uExtra.xy : uSpans[lane]; float mark = kind + 8.0 * float(lane), from = lane == uHero ? min(uSpans[lane].x, uExtra.x) : uSpans[lane].x;
        vec4 P = texelFetch(uPos, me, 0), V = texelFetch(uVel, me, 0), Q = texelFetch(uTurn, me, 0);
        if (uFirst > 0.5 || (abs(V.w - mark) > 0.5 && !more)) {
          float a = 6.2832 * hash(id * 3.1 + 1.0), q = sqrt(hash(id * 5.3 + 2.0)) * uRad[lane] * 0.86;
          oPos = vec4(mix(span.x, span.y, hash(id * 2.3 + 4.0)), cos(a) * q, sin(a) * q, seed); oVel = vec4(0.0, 0.0, 0.0, mark);
          oTurn = normalize(vec4(hash(id + 11.0), hash(id + 12.0), hash(id + 13.0), hash(id + 14.0)) - 0.5); return;
        }
        vec3 p = P.xyz, v = V.xyz;
        if (germ) { float born = hash(id * 7.7) * 2.6 + 0.05; if (uTouch.z < born) { float a = 6.2832 * hash(id * 3.9), q = sqrt(hash(id * 8.1)) * 0.34; oPos = vec4(uTouch.x + sin(a) * q, uTouch.w + 0.25 * hash(id * 5.7), uTouch.y + cos(a) * q, seed); oVel = vec4(0.0, 0.0, 0.0, mark); oTurn = Q; return; } }
        float R = radius(lane, p.x), r = length(p.yz), e = min(r / R, 1.0); vec2 out2 = p.yz / max(r, 0.001);
        // Fastest in the middle, slowest at the wall, and a beat about once a second
        float beat = 0.82 + 0.36 * pow(0.5 + 0.5 * sin(uTime * 5.6 - p.x * 0.08), 3.0);
        float stall = lane == uHero && uHero >= 0 && uTouch.z > 0.0 ? 1.0 - 0.55 * exp(-pow((p.x - uTouch.x) / 5.0, 2.0)) : 1.0; vec3 want = vec3(uSpeed * stall * beat * (1.0 - 0.92 * e * e) - uDrift, 0.10 * noise(vec3(p.x * 0.25, p.y * 0.4, uTime * 0.15 + seed * 3.0)), 0.10 * noise(vec3(p.z * 0.4, p.x * 0.25, uTime * 0.15 + 7.0 + seed * 3.0)));
        if (germ) want.yz += 0.55 * vec2(noise(vec3(p.x * 0.9, seed * 40.0, uTime * 0.5)), noise(vec3(p.x * 0.9, seed * 40.0 + 9.0, uTime * 0.5)));
        // Red cells are lifted off the wall. Platelets and white cells are pushed out to it.
        want.yz += out2 * (kind > 2.5 ? 0.0 : kind > 0.5 ? 0.22 * (0.80 - e) : (uHero < 0 ? -0.30 : -0.10) * smoothstep(0.72, 0.95, e));
        vec3 push = vec3(0.0); float half_ = uGap * 0.5 * (stall < 0.95 ? mix(1.0, 0.86, (1.0 - stall) * 1.8) : 1.0), mine = kind > 2.5 ? 0.1 : kind > 1.5 ? 0.75 : kind > 0.5 ? half_ * 0.55 : half_; ivec3 c = cellOf(lane, p, from);
        if (kind < 2.5) for (int k = -1; k <= 1; k++) for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
          ivec3 g = c + ivec3(i, j, k); if (!inside(g)) continue;
          vec4 o = texelFetch(uGrid, spot(lane, g), 0); if (o.w < 0.0 || o.w == id) continue;
          vec3 d = p - o.xyz; float l = length(d), gap = mine + (uHero < 0 && o.w < 2.0 ? 0.75 : half_); if (l < gap) push += d / max(l, 0.01) * (gap - l);
        }
        // Into the picture, to find what the pointer is doing there
        vec3 m, dir, a, b; frame(lane, p.x, m, dir, a, b); vec3 w = m + a * p.y + b * p.z, eye = (uView * vec4(w, 1.0)).xyz; vec4 h = uProj * vec4(eye, 1.0); vec2 at = h.xy / h.w * 0.5 + 0.5; float deep = -eye.z; vec3 spin = vec3(0.0), lift = vec3(0.0);
        vec3 right = vec3(uView[0][0], uView[1][0], uView[2][0]), up = vec3(uView[0][1], uView[1][1], uView[2][1]);
        if (deep > 0.3 && all(greaterThan(at, vec2(-0.05))) && all(lessThan(at, vec2(1.05)))) {
          float reach = uHero < 0 ? 2.4 * exp(-deep * 0.045) : 1.5; vec2 s = texture(uStir, at).xy * 2.0 * deep / vec2(uProj[0][0], uProj[1][1]) * reach * uStirK; lift = right * s.x + up * s.y;
          vec2 q = 1.0 / vec2(160.0, 90.0); float curl = (texture(uStir, at + vec2(q.x, 0)).y - texture(uStir, at - vec2(q.x, 0)).y) - (texture(uStir, at + vec2(0, q.y)).x - texture(uStir, at - vec2(0, q.y)).x);
          spin = -normalize(w - uEye) * curl * 16.0 * uStirK + cross(vec3(uView[0][2], uView[1][2], uView[2][2]), lift) * 0.9;
          // The words keep their side of the picture, and nothing swims into the lens
          if (uClear > 0.0) { float across = eye.x / max(deep, 0.3); lift += right * uClear * 1.25 * smoothstep(0.18, -0.55, across + 0.45 * noise(vec3(p.x * 0.35, seed * 2.0, uTime * 0.07))) * smoothstep(24.0, 8.0, deep);
            lift += normalize(right * eye.x + up * eye.y + 0.001) * uClear * (0.8 + 1.3 * fract(seed * 17.0)) * smoothstep(3.2, 0.8, length(eye.xy)) * smoothstep(5.0, 2.0, deep); }
        }
        // The camera has a body of its own, and so has the one cell of chapter 2: others slide round them
        vec3 off = w - uEye; float room = length(off), touch = uBody - room; if (touch > 0.0) { vec3 o3 = normalize(off + right * 0.25); lift += o3 * touch * 5.0; vec3 slip = o3 * touch * min(1.0, uDt * 6.0); p += vec3(dot(slip, dir), dot(slip, a), dot(slip, b)); }
        off = w - uKeep.xyz; room = length(off); touch = uKeep.w - room; if (touch > 0.0) { vec3 o3 = off / max(room, 0.01); lift += o3 * touch * 4.0; vec3 slip = o3 * touch * min(1.0, uDt * 5.0); p += vec3(dot(slip, dir), dot(slip, a), dot(slip, b)); }
        want += vec3(dot(lift, dir), dot(lift, a), dot(lift, b));
        v += (want - v) * min(1.0, uDt * (3.2 + min(6.0, length(lift) * 2.0))) + push * uDt * 9.0; v = clamp(v, vec3(-9.0), vec3(9.0));
        p += v * uDt + push * min(0.35, uDt * 7.0);
        r = length(p.yz); float most = max(0.02, kind > 2.5 ? R * 0.96 : kind > 0.5 ? min(R * 0.95 - 0.2, R * 0.9) : uHero < 0 ? R * 0.95 - 0.40 : max(R * 0.98 - 0.34, R * 0.30));
        if (r > most) { p.yz *= mix(1.0, most / r, min(1.0, uDt * 14.0)); v.yz -= out2 * max(0.0, dot(v.yz, out2)); }
        // Out at one end and in at the other, at another place across, so no pattern comes round again
        float len = span.y - span.x;
        if (!germ && (p.x > span.y || p.x < span.x)) { p.x += p.x > span.y ? -len : len; p.x = clamp(p.x, span.x, span.y); float t = 6.2832 * hash(seed * 91.0 + uTime), k = sqrt(hash(seed * 57.0 + uTime * 1.3)) * R * (kind > 0.5 ? 0.9 : 0.8); p.yz = vec2(cos(t), sin(t)) * k; }
        // Slower blood on one side than on the other rolls them over
        vec3 radial = a * out2.x + b * out2.y; spin += cross(radial, dir) * (-0.75 * e) * (0.6 + seed) * clamp(uSpeed / 2.3, 0.2, 1.0) + vec3(noise(vec3(id * 0.37, uTime * 0.12, 0.0)), noise(vec3(id * 0.37, uTime * 0.12, 5.0)), noise(vec3(id * 0.37, uTime * 0.12, 9.0))) * 0.9;
        spin = clamp(spin, vec3(-5.0), vec3(5.0)); Q = normalize(Q + 0.5 * uDt * mul(vec4(spin, 0.0), Q));
        oPos = vec4(p, seed); oVel = vec4(v, mark); oTurn = Q;
      }`, this.u);
  }

  get now() { return this.state.now; }
  /** How the cells are shared out. A cell that changes vessel starts anew in the other one. */
  share(counts: number[]) { let sum = 0; for (let i = 0; i < 8; i++) { sum += Math.round(counts[i] ?? 0); this.ends[i] = Math.min(this.count - this.extra.count - this.germs, sum); } }
  laneOf(id: number) { for (let i = 0; i < 8; i++) if (id < this.ends[i]) return i; return Math.max(0, this.u.uHero.value as number); }

  ready(gl: THREE.WebGLRenderer) { return gl.compileAsync(this.scene, this.camera); }
  step(gl: THREE.WebGLRenderer, dt: number) {
    const s = this.state, u = this.u; const read = () => { u.uPos.value = s.now.textures[0]; u.uVel.value = s.now.textures[1]; u.uTurn.value = s.now.textures[2]; };
    if (!u.uFirst.value) { read(); this.empty.draw(gl, this.grid); gl.render(this.scene, this.camera); }
    u.uDt.value = dt; u.uTime.value += dt; u.uPulse.value = u.uTime.value; this.step1.draw(gl, s.next); s.swap(); u.uFirst.value = 0; read();
  }

  dispose() { this.state.dispose(); this.grid.dispose(); this.step1.dispose(); this.empty.dispose(); this.points.geometry.dispose(); (this.points.material as THREE.Material).dispose(); }
}
