import * as THREE from 'three';
import { HEAD, NOISE, VESSEL } from './glsl';
import { Pair, Pass, target, type Uniforms } from './pass';

const CELL = 0.62, ACROSS = 20;

/**
 * The cells: where each one is, how it moves and how it is turned, all held in textures. Each follows the flow, keeps its
 * distance from the others, stays off the wall and is carried by whatever the pointer stirs up.
 */
export class Crowd {
  readonly size: number; readonly count: number;
  private readonly state: Pair; private readonly grid: THREE.WebGLRenderTarget; private readonly step1: Pass;
  private readonly points: THREE.Points; private readonly scene = new THREE.Scene(); private readonly camera = new THREE.Camera(); private readonly long: number;
  readonly u: Uniforms;

  constructor(count: number, vessel: Uniforms, private readonly span: [number, number]) {
    const n = this.size = Math.ceil(Math.sqrt(count)); this.count = n * n;
    const opts = { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter } as const;
    this.state = new Pair(target(n, n, { ...opts, count: 3 }), target(n, n, { ...opts, count: 3 }));
    this.long = Math.ceil((span[1] - span[0]) / CELL) + 1;
    this.grid = target(this.long, ACROSS * ACROSS, opts);
    this.u = { ...vessel, uPos: { value: null }, uVel: { value: null }, uTurn: { value: null }, uGrid: { value: this.grid.texture }, uSpan: { value: new THREE.Vector2(...span) }, uDt: { value: 0 }, uTime: { value: 0 }, uDrift: { value: 1.05 }, uStir: { value: null }, uView: { value: new THREE.Matrix4() }, uProj: { value: new THREE.Matrix4() }, uEye: { value: new THREE.Vector3() }, uClear: { value: 1 }, uFirst: { value: 1 } };
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.count * 3), 3));
    this.points = new THREE.Points(geo, new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: this.u, depthTest: false, depthWrite: false,
      vertexShader: `${HEAD} uniform sampler2D uPos; uniform vec2 uSpan; out vec4 v; void main() { ivec2 t = ivec2(gl_VertexID % ${n}, gl_VertexID / ${n}); vec3 p = texelFetch(uPos, t, 0).xyz; v = vec4(p, float(gl_VertexID)); vec3 c = floor((p - vec3(uSpan.x, vec2(${(-ACROSS * CELL / 2).toFixed(3)}))) / ${CELL}); gl_PointSize = 1.0; gl_Position = vec4((c.x + 0.5) / ${this.long}.0 * 2.0 - 1.0, (c.y + c.z * ${ACROSS}.0 + 0.5) / ${ACROSS * ACROSS}.0 * 2.0 - 1.0, 0.0, 1.0); }`,
      fragmentShader: `${HEAD} in vec4 v; out vec4 o; void main() { o = v; }` }));
    this.points.frustumCulled = false; this.scene.add(this.points);
    this.step1 = new Pass(`${NOISE}${VESSEL}
      uniform sampler2D uPos, uVel, uTurn, uGrid, uStir; uniform vec2 uSpan; uniform float uDt, uTime, uDrift, uClear, uFirst; uniform mat4 uView, uProj; uniform vec3 uEye;
      layout(location = 0) out vec4 oPos; layout(location = 1) out vec4 oVel; layout(location = 2) out vec4 oTurn;
      vec4 mul(vec4 a, vec4 b) { return vec4(a.w * b.xyz + b.w * a.xyz + cross(a.xyz, b.xyz), a.w * b.w - dot(a.xyz, b.xyz)); }
      void main() {
        ivec2 me = ivec2(gl_FragCoord.xy); float id = float(me.x + me.y * ${n}), seed = hash(id + 0.5); float kind = id < 2.0 ? 2.0 : hash(id * 1.7 + 9.0) < 0.055 ? 1.0 : 0.0; // white cell, platelet, red cell
        if (uFirst > 0.5) {
          float a = 6.2832 * hash(id * 3.1 + 1.0), q = sqrt(hash(id * 5.3 + 2.0)) * uRadius * 0.86;
          oPos = vec4(mix(uSpan.x, uSpan.y, hash(id * 2.3 + 4.0)), cos(a) * q, sin(a) * q, seed); oVel = vec4(0.0, 0.0, 0.0, kind);
          oTurn = normalize(vec4(hash(id + 11.0), hash(id + 12.0), hash(id + 13.0), hash(id + 14.0)) - 0.5); return;
        }
        vec4 P = texelFetch(uPos, me, 0), V = texelFetch(uVel, me, 0), Q = texelFetch(uTurn, me, 0); vec3 p = P.xyz, v = V.xyz;
        float R = radius(p.x), r = length(p.yz), e = min(r / R, 1.0); vec2 out2 = p.yz / max(r, 0.001);
        // Fastest in the middle, slowest at the wall, and a beat about once a second
        float beat = 0.82 + 0.36 * pow(0.5 + 0.5 * sin(uTime * 5.6 - p.x * 0.08), 3.0);
        vec3 want = vec3(2.3 * beat * (1.0 - 0.92 * e * e) - uDrift, 0.10 * noise(vec3(p.x * 0.25, p.y * 0.4, uTime * 0.15 + seed * 3.0)), 0.10 * noise(vec3(p.z * 0.4, p.x * 0.25, uTime * 0.15 + 7.0 + seed * 3.0)));
        // Red cells are lifted off the wall. Platelets and white cells are pushed out to it.
        want.yz += out2 * (kind > 0.5 ? 0.22 * (0.80 - e) : -0.30 * smoothstep(0.72, 0.95, e));
        // Neighbours
        vec3 push = vec3(0.0); float mine = kind > 1.5 ? 0.75 : kind > 0.5 ? 0.22 : 0.40; ivec3 c = ivec3(floor((p - vec3(uSpan.x, vec2(${(-ACROSS * CELL / 2).toFixed(3)}))) / ${CELL}));
        for (int k = -1; k <= 1; k++) for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
          ivec3 g = c + ivec3(i, j, k); if (any(lessThan(g, ivec3(0))) || any(greaterThanEqual(g, ivec3(${this.long}, ${ACROSS}, ${ACROSS})))) continue;
          vec4 o = texelFetch(uGrid, ivec2(g.x, g.y + g.z * ${ACROSS}), 0); if (o.w < 0.0 || o.w == id) continue;
          vec3 d = p - o.xyz; float l = length(d), gap = mine + (o.w < 2.0 ? 0.75 : 0.40); if (l < gap) push += d / max(l, 0.01) * (gap - l);
        }
        // Into the picture, to find what the pointer is doing there
        vec3 m, dir, a, b; frame(p.x, m, dir, a, b); vec3 w = m + a * p.y + b * p.z, eye = (uView * vec4(w, 1.0)).xyz; vec4 h = uProj * vec4(eye, 1.0); vec2 at = h.xy / h.w * 0.5 + 0.5; float deep = -eye.z; vec3 spin = vec3(0.0), lift = vec3(0.0);
        vec3 right = vec3(uView[0][0], uView[1][0], uView[2][0]), up = vec3(uView[0][1], uView[1][1], uView[2][1]);
        if (deep > 0.3 && all(greaterThan(at, vec2(-0.05))) && all(lessThan(at, vec2(1.05)))) {
          vec2 s = texture(uStir, at).xy * 2.0 * deep / vec2(uProj[0][0], uProj[1][1]) * 2.4 * exp(-deep * 0.045); lift = right * s.x + up * s.y;
          vec2 q = 1.0 / vec2(160.0, 90.0); float curl = (texture(uStir, at + vec2(q.x, 0)).y - texture(uStir, at - vec2(q.x, 0)).y) - (texture(uStir, at + vec2(0, q.y)).x - texture(uStir, at - vec2(0, q.y)).x);
          spin = -normalize(w - uEye) * curl * 16.0 + cross(vec3(uView[0][2], uView[1][2], uView[2][2]), lift) * 0.9;
          // The words keep their side of the picture, and nothing swims into the lens
          float across = eye.x / max(deep, 0.3); lift += right * uClear * 1.25 * smoothstep(0.18, -0.55, across + 0.45 * noise(vec3(p.x * 0.35, seed * 2.0, uTime * 0.07))) * smoothstep(24.0, 8.0, deep);
          lift += normalize(right * eye.x + up * eye.y + 0.001) * (0.8 + 1.3 * fract(seed * 17.0)) * smoothstep(3.2, 0.8, length(eye.xy)) * smoothstep(5.0, 2.0, deep);
        }
        // The camera has a body of its own: cells slide round it and never cover the lens
        vec3 off = w - uEye; float room = length(off), touch = 2.3 - room; if (touch > 0.0) { vec3 o3 = normalize(off + right * 0.25); lift += o3 * touch * 5.0; vec3 slip = o3 * touch * min(1.0, uDt * 6.0); p += vec3(dot(slip, dir), dot(slip, a), dot(slip, b)); }
        want += vec3(dot(lift, dir), dot(lift, a), dot(lift, b));
        v += (want - v) * min(1.0, uDt * (3.2 + min(6.0, length(lift) * 2.0))) + push * uDt * 9.0; v = clamp(v, vec3(-9.0), vec3(9.0));
        p += v * uDt + push * min(0.35, uDt * 7.0);
        r = length(p.yz); float most = R * 0.95 - (kind > 0.5 ? 0.2 : 0.42); if (r > most) { p.yz *= mix(1.0, most / r, min(1.0, uDt * 14.0)); v.yz -= out2 * max(0.0, dot(v.yz, out2)); }
        // Out at one end and in at the other, at another place across, so no pattern comes round again
        float len = uSpan.y - uSpan.x;
        if (p.x > uSpan.y || p.x < uSpan.x) { p.x += p.x > uSpan.y ? -len : len; float t = 6.2832 * hash(seed * 91.0 + uTime), k = sqrt(hash(seed * 57.0 + uTime * 1.3)) * uRadius * (kind > 0.5 ? 0.9 : 0.82); p.yz = vec2(cos(t), sin(t)) * k; }
        // Slower blood on one side than on the other rolls them over
        vec3 radial = a * out2.x + b * out2.y; spin += cross(radial, dir) * (-0.75 * e) * (0.6 + seed) + vec3(noise(vec3(id * 0.37, uTime * 0.12, 0.0)), noise(vec3(id * 0.37, uTime * 0.12, 5.0)), noise(vec3(id * 0.37, uTime * 0.12, 9.0))) * 0.9;
        spin = clamp(spin, vec3(-5.0), vec3(5.0)); Q = normalize(Q + 0.5 * uDt * mul(vec4(spin, 0.0), Q));
        oPos = vec4(p, seed); oVel = vec4(v, kind); oTurn = Q;
      }`, this.u);
  }

  step(gl: THREE.WebGLRenderer, dt: number) {
    const s = this.state, u = this.u; const read = () => { u.uPos.value = s.now.textures[0]; u.uVel.value = s.now.textures[1]; u.uTurn.value = s.now.textures[2]; };
    if (!u.uFirst.value) {
      read(); const old = gl.getClearColor(new THREE.Color()), alpha = gl.getClearAlpha();
      gl.setRenderTarget(this.grid); gl.setClearColor(0x000000, 0); gl.clear();
      // An empty place holds zeros, and the first cell has number zero, so empty has to be written as less than nothing
      this.empty.draw(gl, this.grid); gl.render(this.scene, this.camera); gl.setClearColor(old, alpha);
    }
    u.uDt.value = dt; u.uTime.value += dt; this.step1.draw(gl, s.next); s.swap(); u.uFirst.value = 0; read();
  }
  private readonly empty = new Pass('out vec4 o; void main() { o = vec4(0.0, 0.0, 0.0, -1.0); }', {});

  dispose() { this.state.dispose(); this.grid.dispose(); this.step1.dispose(); this.empty.dispose(); this.points.geometry.dispose(); (this.points.material as THREE.Material).dispose(); }
}
