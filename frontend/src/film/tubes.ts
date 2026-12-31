import * as THREE from 'three';
import { HEAD, LIGHT, NOISE, VESSEL } from './glsl';
import type { Uniforms } from './pass';

/**
 * The eight vessels from outside: a far wall behind the cells and a near wall in front of them. Clear where you look straight
 * through, milky and bright where you look along the wall. A last pass writes how far away the edges are, for the focus.
 */
export function tubes(shared: Uniforms, along = 420, around = 44) {
  const at: number[] = [], index: number[] = [];
  for (let i = 0; i <= along; i++) for (let a = 0; a <= around; a++) at.push(i / along, a / around, 0);
  for (let i = 0; i < along; i++) for (let a = 0; a < around; a++) { const p = i * (around + 1) + a, r = p + around + 1; index.push(p, r, p + 1, p + 1, r, r + 1); }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setIndex(index); g.instanceCount = 8;
  const vertexShader = `${HEAD}${NOISE}${VESSEL} in vec3 position; uniform mat4 uView, uProj; uniform vec2 uSpans[8]; uniform float uLight[8], uAwayFade, uSpoiled, uFront; uniform vec2 uScan; uniform vec3 uSick; out vec3 vWorld, vN, vD; out vec2 vAt; out float vDeep; flat out float vLit; flat out int vWho; out vec4 vMood;
    void main() { int v = gl_InstanceID; vWho = v; bool hero = v == uHero; float far = hero ? uStart + uLength : uSpans[v].y + 6.0, s = mix(uStart, far, position.x); float f = position.y * 6.2831853; vec3 c, d, a, b; frame(v, s, c, d, a, b); vec3 n = a * cos(f) + b * sin(f);
      float R = radius(v, s), e = 0.15; R += 0.075 + 0.05 * uRad[v]; float slope = (radius(v, s + e) - radius(v, s - e)) / (2.0 * e);
      R *= 1.0 + 0.045 * noise(vec3(cos(f) * 1.2 + float(v) * 9.0, sin(f) * 1.2, s * 0.32)); vN = normalize(n - d * slope);
      if (hero) { float ds = s - uDent.x, da = R * (mod(f - uDent.y + 3.14159, 6.2831853) - 3.14159), k = uDent.z * exp(-(ds * ds + da * da) / (uDent.w * uDent.w)); R -= k; vN = normalize(vN + (d * ds + (b * cos(f) - a * sin(f)) * da) * k * -1.6 / (uDent.w * uDent.w)); }
      float g = gap(v, s); vWorld = c + n * R; vD = d; vAt = vec2(s, f); vLit = uLight[v]; vMood = vec4(uGone > 0.5 ? 1.0 - 0.62 * g * (1.0 - smoothstep(uSeal.y - 2.0, uSeal.y, s) * step(uSeal.y - 2.0, uFront)) : 1.0 - g * uAwayFade, max(g * uSpoiled * (1.0 - uGone), hero ? 0.7 * uSick.z * smoothstep(uSick.x - 1.0, uSick.x + 1.0, s) * (1.0 - smoothstep(uSick.y - 5.0, uSick.y, s)) * (1.0 - uGone) : 0.0), hero ? uScan.y * exp(-(s - uScan.x) * (s - uScan.x) * 2.2) : 0.0, hero ? uSeal.z * max(exp(-pow((s - uSeal.x) / 0.9, 2.0)), exp(-pow((s - uSeal.y) / 0.9, 2.0))) : 0.0);
      vec4 q = uView * vec4(vWorld, 1.0); vDeep = -q.z; gl_Position = vLit < 0.01 ? vec4(2.0, 2.0, 2.0, 1.0) : uProj * q; }`;
  const common = `${HEAD}${NOISE}${LIGHT} in vec3 vWorld, vN, vD; in vec2 vAt; in float vDeep; flat in float vLit; in vec4 vMood; uniform vec3 uEye; uniform float uTime, uMilk; out vec4 o;
    uniform vec4 uSeal; uniform vec3 uAway; uniform float uGone, uFront; uniform int uHero; flat in int vWho;
    float look(out vec3 n, out vec3 v) { if (vWho == uHero) { if (uGone > 0.5 && vAt.x > max(uSeal.x, uFront - 1.2) && vAt.x < uSeal.y) discard; if (dot(uAway, uAway) > 0.01 && min(abs(vAt.x - uSeal.x), abs(vAt.x - uSeal.y)) < 0.35) discard; } v = normalize(uEye - vWorld); n = normalize(vN); float w1 = sin(vAt.x * 1.3 + 2.0 * sin(vAt.y * 2.0)), w2 = sin(vAt.x * 0.7 - vAt.y * 3.0 + 1.7); n = normalize(n + 0.035 * vec3(w1, w1 * w2, w2)); return sqrt(max(0.0, 1.0 - pow(abs(dot(normalize(vN), v)), 2.0))); }`;
  const paint = (near: boolean) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: shared, vertexShader, side: near ? THREE.FrontSide : THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    fragmentShader: `${common}
    void main() { vec3 n, v; float x = look(n, v); vec3 L1 = uLamp - vWorld, L2 = uLamp2 - vWorld, L3 = uKey - vWorld; float d1 = length(L1), d2 = length(L2), d3 = length(L3); L1 /= d1; L2 /= d2; L3 /= d3; if (dot(n, v) < 0.0) n = -n;
      float I1 = uPower.x * 660.0 / (d1 * d1 + 60.0), I2 = uPower.y * 34.0 / (d2 * d2 + 8.0), I3 = uPower.z * 13.0 / (d3 * d3 + 6.0);
      // Near its edge we look along the wall and through all of its thickness
      float rim = smoothstep(0.70, 0.99, x), body = ${near ? '0.045' : '0.16'} + 0.18 * x * x, alpha = (body + 0.70 * rim * rim) * uMilk * (1.0 - 0.55 * smoothstep(0.975, 1.0, x));
      vec3 side = normalize(vWorld - uEye), skin = vec3(0.86, 0.19, 0.16), deep = vec3(0.42, 0.030, 0.026);
      vec3 col = mix(deep, skin, 0.25 + 0.75 * rim) * (vec3(1.0, 0.56, 0.44) * I1 * (0.16 + 0.34 * max(dot(n, L1), 0.0) + 0.42 * rim * pow(max(dot(side, L1), 0.0), 2.0)) + vec3(1.0, 0.62, 0.52) * I2 * (0.22 + 0.60 * max(dot(n, L2), 0.0)) + WHITE * I3 * (0.10 + 0.35 * max(dot(n, L3), 0.0)) + 0.045);
      vec3 shine = ${near ? `WARM * I1 * 0.05 * ggx(max(dot(n, normalize(v + L1)), 0.0), 0.42) * max(dot(n, L1), 0.0) + vec3(1.0, 0.66, 0.54) * I2 * 0.16 * ggx(max(dot(n, normalize(v + L2)), 0.0), 0.40) * max(dot(n, L2), 0.0) + WHITE * I3 * 0.08 * ggx(max(dot(n, normalize(v + L3)), 0.0), 0.40) * max(dot(n, L3), 0.0)` : 'vec3(0.0)'};
      float gleam = max(shine.r, max(shine.g, shine.b)); alpha = clamp(alpha + gleam * 0.6, 0.0, 0.97);
      col = mix(col, dot(col, vec3(0.45, 0.4, 0.15)) * vec3(0.62, 0.40, 0.33), vMood.y * 0.75); col *= 1.0 - 0.45 * vMood.w; alpha = mix(alpha, 0.95, vMood.w * 0.6);
      col = (col + shine / max(alpha, 0.2)) * vLit + vec3(0.62, 0.86, 1.0) * vMood.z * (0.55 + 1.3 * rim); alpha = max(alpha, vMood.z * 0.55) * vMood.x * smoothstep(0.0, 0.25, vLit);
      o = vec4(sound(air(col, -v, uEye, vDeep), 0.0).rgb, alpha); }` });
  const depth = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: shared, vertexShader, side: THREE.FrontSide, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.ZeroFactor,
    fragmentShader: `${common} void main() { if (vWho == uHero && ((uGone > 0.5 && vAt.x > max(uSeal.x, uFront - 1.2) && vAt.x < uSeal.y) || (dot(uAway, uAway) > 0.01 && min(abs(vAt.x - uSeal.x), abs(vAt.x - uSeal.y)) < 0.35))) discard; float c = dot(normalize(vN), normalize(uEye - vWorld)); if (1.0 - c * c < 0.7056 || vMood.x < 0.3 || vLit < 0.1) discard; o = vec4(0.0, 0.0, 0.0, vDeep); }` });
  const make = (m: THREE.Material, order: number) => { const x = new THREE.Mesh(g, m); x.frustumCulled = false; x.renderOrder = order; return x; };
  const group = new THREE.Group(); group.add(make(paint(false), 1), make(paint(true), 3), make(depth, 4)); return group;
}

/** The tissue in the full picture is the small one, enlarged. It is out of focus, so nobody can tell. */
export function enlarged(shared: Uniforms) {
  const m = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)), new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: shared, depthTest: false, depthWrite: false,
    vertexShader: `${HEAD} in vec3 position; out vec2 uv; void main() { uv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`, fragmentShader: `${HEAD} in vec2 uv; uniform sampler2D uBehind; out vec4 o; void main() { o = vec4(textureLod(uBehind, uv, 1.0).rgb, 160.0); }` }));
  m.frustumCulled = false; m.renderOrder = -1; return m;
}

/** The tissue far behind: dim, warm on the side of the light, with the shadows of other vessels that only just can be made out. */
export function tissue(shared: Uniforms) {
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const m = new THREE.Mesh(g, new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: shared, depthTest: false, depthWrite: false,
    vertexShader: `${HEAD} in vec3 position; uniform mat4 uView, uProj; out vec3 vDir; void main() { gl_Position = vec4(position.xy, 0.0, 1.0); vec3 e = vec3((position.xy + vec2(uProj[2][0], uProj[2][1])) / vec2(uProj[0][0], uProj[1][1]), -1.0); vDir = transpose(mat3(uView)) * e; }`,
    fragmentShader: `${HEAD}${NOISE} in vec3 vDir; uniform vec3 uEye, uLow, uHigh, uLamp; uniform float uTime, uVeins; out vec4 o;
      void main() { vec3 d = normalize(vDir), p = uEye + d * ((-52.0 - uEye.z) / min(d.z, -0.05)); p = clamp(p, vec3(-400.0), vec3(400.0)); float g = max(dot(d, normalize(uLamp - uEye)), 0.0);
        float bend = 3.0 * sin(p.y * 0.045 + 0.6) + 5.0 * noise(vec3(p.y * 0.02, 3.0, uTime * 0.01)), x = p.x + bend, veins = 0.0; for (int i = 0; i < 7; i++) { float c = -62.0 + float(i) * 19.0 + 5.0 * sin(float(i) * 4.1), w = 3.2 + 1.6 * sin(float(i) * 2.7), k = (x - c) / w; veins += exp(-k * k * k * k) * (0.35 + 0.65 * smoothstep(0.4, 1.0, abs(k))) * (0.6 + 0.4 * sin(float(i) * 7.0)); }
        float cloud = 0.5 + 0.9 * noise(p * vec3(0.022, 0.016, 0.02) + vec3(0.0, uTime * 0.02, 0.0)) + 0.4 * noise(p * 0.055); vec3 c = mix(uLow, uHigh, clamp(0.10 + 0.95 * pow(g, 3.0) + 0.30 * cloud * g, 0.0, 1.3)); c *= 0.75 + 0.45 * cloud; c += uHigh * veins * uVeins * (0.10 + 0.45 * pow(g, 2.0)); o = vec4(max(c, 0.0), 160.0); }` }));
  m.frustumCulled = false; m.renderOrder = -1; return m;
}

/** The thin plane of light that crosses the vessel in the test. It is seen nearly from its edge. */
export function plane(shared: Uniforms) {
  const m = new THREE.Mesh(new THREE.RingGeometry(0, 1, 72, 1), new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: shared, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    vertexShader: `${HEAD}${VESSEL} in vec3 position; uniform mat4 uView, uProj; uniform vec2 uScan; out vec2 vP; void main() { vec3 c, d, a, b; frame(max(uHero, 0), uScan.x, c, d, a, b); vP = position.xy; vec3 w = c + (a * position.x + b * position.y) * 4.3 + d * 0.0; gl_Position = uScan.y < 0.01 ? vec4(2.0, 2.0, 2.0, 1.0) : uProj * uView * vec4(w, 1.0); }`,
    fragmentShader: `${HEAD} in vec2 vP; uniform vec2 uScan; out vec4 o; void main() { float r = length(vP); o = vec4(vec3(0.34, 0.52, 0.66) * uScan.y * (1.0 - smoothstep(0.62, 1.0, r)) * (0.55 + 0.9 * smoothstep(0.42, 0.60, r)), 0.0); }` }));
  m.frustumCulled = false; m.renderOrder = 5; return m;
}
