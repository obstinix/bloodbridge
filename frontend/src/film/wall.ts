import * as THREE from 'three';
import { HEAD, LIGHT, NOISE, VESSEL } from './glsl';
import { Pass, target, type Uniforms } from './pass';

const LONG = 50.4; // after this far along, the relief begins again
/**
 * The relief of the wall, drawn once: flat cells about 42 by 11 micrometres with a soft swelling where the nucleus is.
 * It meets itself at both ends and on the way round. Working it out for every pixel of every frame was most of the film's cost.
 */
export function relief(gl: THREE.WebGLRenderer) {
  const map = target(2048, 1024, { format: THREE.RedFormat, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); map.texture.wrapS = map.texture.wrapT = THREE.RepeatWrapping; map.texture.anisotropy = 8;
  const draw = new Pass(`${NOISE} out vec4 o; const vec2 N = vec2(12.0, 30.0);
    float ring(vec2 p, float a, float b, float c) { vec2 t = p * 6.2831853; return noise(vec3(cos(t.y) * b + cos(t.x) * a + c, sin(t.y) * b, sin(t.x) * a)); }
    // Nearest seam between the flat cells, and how far this place is from the middle of its cell
    vec2 tiles(vec2 p) { p *= N; vec2 i = floor(p), f = fract(p), best, off; float d = 9.0;
      for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y), r = g + 0.15 + 0.7 * hash2(mod(i + g, N)) - f; float e = dot(r, r); if (e < d) { d = e; best = g; off = r; } }
      float seam = 9.0; for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) { vec2 g = best + vec2(x, y), r = g + 0.15 + 0.7 * hash2(mod(i + g, N)) - f; if (dot(off - r, off - r) > 1e-4) seam = min(seam, dot(0.5 * (off + r), normalize(r - off))); }
      return vec2(seam, sqrt(d)); }
    void main() { vec2 t = tiles(uv + vec2(0.007, 0.004) * ring(uv, 6.4, 4.6, 0.0)); o = vec4(0.028 * smoothstep(0.0, 0.18, t.x) + 0.27 * exp(-t.y * t.y * 9.0) + 0.14 * ring(uv, 2.4, 2.2, 3.0) + 0.030 * ring(uv, 8.8, 8.0, 9.0), 0.0, 0.0, 1.0); }`, {});
  return { map, draw: () => { draw.draw(gl, map); draw.dispose(); gl.setRenderTarget(null); } };
}

/** The living inner wall: long flat cells lying along the flow, moist, and lit through from behind. */
export function wall(shared: Uniforms, along = 260, around = 128) {
  const at: number[] = [], index: number[] = [];
  for (let i = 0; i <= along; i++) for (let a = 0; a <= around; a++) at.push(i / along, a / around, 0);
  for (let i = 0; i < along; i++) for (let a = 0; a < around; a++) { const p = i * (around + 1) + a, r = p + around + 1; index.push(p, p + 1, r, p + 1, r + 1, r); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setIndex(index);
  const mesh = new THREE.Mesh(g, new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: shared, side: THREE.DoubleSide,
    vertexShader: `${HEAD}${NOISE}${VESSEL} in vec3 position; uniform mat4 uView, uProj; uniform float uGoneBy; out vec3 vWorld, vN, vD, vS; out vec2 vAt; out float vDeep;
      void main() { float s = uStart + position.x * uLength, f = position.y * 6.2831853; vec3 c, d, a, b; frame(0, s, c, d, a, b); vec3 n = a * cos(f) + b * sin(f);
        float R = radius(0, s) * (1.0 + 0.03 * noise(vec3(cos(f) * 1.3, sin(f) * 1.3, (s + uGoneBy) * 0.16))); vWorld = c + n * R; vN = -n; vD = d; vS = cross(d, n); vAt = vec2(s + uGoneBy, f / 6.2831853); vec4 e = uView * vec4(vWorld, 1.0); vDeep = -e.z; gl_Position = uProj * e; }`,
    fragmentShader: `${HEAD}${NOISE}${LIGHT} const float LONG = ${LONG.toFixed(1)}; in vec3 vWorld, vN, vD, vS; in vec2 vAt; in float vDeep; uniform vec3 uEye; uniform float uTime; out vec4 o;
      float round_(vec2 p, float a, float b, float c) { float f = p.y * 6.2831853; return noise(vec3(p.x * a + c, vec2(cos(f), sin(f)) * b)); }
      uniform sampler2D uRelief; float high(vec2 p) { return texture(uRelief, vec2(p.x / LONG, p.y)).r; }
      void main() {
        vec3 v = uEye - vWorld; float dist = length(v); v /= dist; float fine = exp(-dist * 0.055), e = 0.05 + dist * 0.014; float h = high(vAt), hx = high(vAt + vec2(e, 0.0)), hy = high(vAt + vec2(0.0, e / 32.0));
        vec3 n = normalize(normalize(vN) - (normalize(vD) * (hx - h) + normalize(vS) * (hy - h)) / e * 0.62 * fine);
        vec3 L1 = uLamp - vWorld, L2 = uLamp2 - vWorld, L3 = uKey - vWorld; float d1 = length(L1), d2 = length(L2), d3 = length(L3); L1 /= d1; L2 /= d2; L3 /= d3; float I1 = uPower.x * 660.0 / (d1 * d1 + 60.0), I2 = uPower.y * 34.0 / (d2 * d2 + 8.0), I3 = uPower.z * 13.0 / (d3 * d3 + 6.0);
        // Light sinks in and comes out redder, so shade is red, never grey
        vec3 red = vec3(0.44, 0.011, 0.021), sink = vec3(0.30, 0.05, 0.03); vec3 b1 = smoothstep(-sink, vec3(1.0), vec3(dot(n, L1))), b2 = smoothstep(-sink, vec3(1.0), vec3(dot(n, L2))), b3 = smoothstep(-sink, vec3(1.0), vec3(dot(n, L3)));
        float shade = 0.45 + 0.75 * smoothstep(-0.35, 0.35, round_(vAt, 0.22, 1.3, -uTime * 0.25) + 0.5 * round_(vAt, 0.6, 3.0, 4.0 - uTime * 0.6));
        vec3 col = red * (WARM * I1 * 0.34 * shade * b1 + SOFT * I2 * 1.1 * b2 + vec3(1.0, 0.58, 0.66) * I3 * 0.70 * b3 + vec3(0.07, 0.02, 0.018)); col *= 0.90 + 0.20 * smoothstep(-0.10, 0.12, h);
        float F = 0.03 + 0.5 * pow(1.0 - max(dot(n, v), 0.0), 5.0); col += WARM * I1 * 0.020 * ggx(max(dot(n, normalize(v + L1)), 0.0), 0.42) * b1 * (1.0 + F * 4.0) + vec3(1.0, 0.40, 0.32) * I2 * 0.04 * ggx(max(dot(n, normalize(v + L2)), 0.0), 0.40) * b2 + vec3(1.0, 0.45, 0.42) * I3 * 0.030 * ggx(max(dot(n, normalize(v + L3)), 0.0), 0.34) * b3;
        col *= vec3(0.84, 0.50, 0.62); // living tissue keeps most of the green for itself
        o = sound(air(col, -v, uEye, vDeep), vDeep); }` }));
  mesh.frustumCulled = false; return mesh;
}
