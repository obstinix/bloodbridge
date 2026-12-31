import * as THREE from 'three';
import { Pass, target } from './pass';

/** What a real lens and film do: focus, a little spill from bright places, tone, darker corners and fine grain. */
export class Lens {
  private half = target(1, 1); private blurred = target(1, 1); private readonly bright = Array.from({ length: 6 }, () => target(1, 1)); private readonly glow = Array.from({ length: 5 }, () => target(1, 1));
  readonly u = { uSharp: { value: null as THREE.Texture | null }, uHalf: { value: null as THREE.Texture | null }, uSoft: { value: null as THREE.Texture | null }, uIn: { value: null as THREE.Texture | null }, uAdd: { value: null as THREE.Texture | null }, uFocus: { value: 6.4 }, uOpen: { value: 0.085 }, uSize: { value: new THREE.Vector2() }, uPx: { value: new THREE.Vector2() }, uTime: { value: 0 }, uGlow: { value: 0.045 }, uExposure: { value: 1.32 }, uVeil: { value: new THREE.Vector4(0.2, 0.006, 0.008, 0) }, uVeilAt: { value: 0 }, uCool: { value: 0 }, uTaps: { value: new THREE.Vector2(44, 40) } };
  // Alpha carries the distance. `uOpen` is the opening of the lens over the width of the view one unit away.
  private readonly shrink = new Pass(`uniform sampler2D uSharp; uniform vec2 uSize; uniform float uFocus, uOpen; out vec4 o; void main() { vec2 e = 0.5 / uSize; vec4 s = vec4(0.0); float far = 0.0;
    for (int i = 0; i < 4; i++) { vec4 c = texture(uSharp, uv + e * vec2(i % 2 == 0 ? -1.0 : 1.0, i < 2 ? -1.0 : 1.0)); float w = 1.0 / (1.0 + max(c.r, max(c.g, c.b)) * 0.25); s += vec4(c.rgb * w, w); far += c.a; } far *= 0.25;
    o = vec4(s.rgb / s.a, clamp(uOpen * (far - uFocus) / max(far, 0.2) / uFocus * uSize.x * 0.5, -26.0, 26.0)); }`, this.u);
  // First the blur this place has itself, then what spills over it from things close to the lens
  private readonly gather = new Pass(`uniform sampler2D uHalf; uniform vec2 uSize; uniform ivec2 uTaps; out vec4 o; void main() { vec2 e = 2.0 / uSize; float A = float(uTaps.x), B = float(uTaps.y); vec4 mid = texture(uHalf, uv); float own = abs(mid.a), wide = max(own, 0.6), n = 1.0, near = 0.0; vec3 sum = mid.rgb, over = vec3(0.0);
    for (int i = 1; i < uTaps.x; i++) { float r = sqrt(float(i) / A) * wide, a = float(i) * 2.39996; vec4 s = texture(uHalf, uv + vec2(cos(a), sin(a)) * r * e); float m = smoothstep(r - 1.0, r + 1.0, s.a > mid.a ? min(abs(s.a), own * 1.5) : abs(s.a)); sum += s.rgb * m; n += m; }
    for (int i = 0; i < uTaps.y; i++) { float r = sqrt((float(i) + 0.5) / B) * 26.0, a = float(i) * 2.39996 + 1.0; vec4 s = texture(uHalf, uv + vec2(cos(a), sin(a)) * r * e); float m = s.a < min(mid.a, 0.0) - 1.0 ? smoothstep(r - 2.0, r + 2.0, -s.a) : 0.0; over += s.rgb * m; near += m; }
    float k = clamp(near / B * 1.7, 0.0, 1.0); vec3 c = sum / n; if (near > 0.0) c = mix(c, over / near, k); o = vec4(c, max(own, k * 6.0)); }`, this.u);
  private readonly mixing = new Pass(`uniform sampler2D uSharp, uSoft; uniform vec2 uSize; uniform float uFocus, uOpen; out vec4 o; float ring(vec2 p) { float d = texture(uSharp, p).a; return uOpen * (d - uFocus) / max(d, 0.2) / uFocus * uSize.x * 0.5; }
    // Beside something sharp, what lies behind it stays sharp for one pixel. Otherwise its edge would turn into steps
    void main() { vec4 a = texture(uSharp, uv), b = texture(uSoft, uv); vec2 e = 1.0 / uSize; float own = ring(uv), k = b.a; if (own > 0.0) k = min(k, max(0.0, min(min(ring(uv + vec2(e.x, 0)), ring(uv - vec2(e.x, 0))), min(ring(uv + vec2(0, e.y)), ring(uv - vec2(0, e.y)))))); o = vec4(mix(a.rgb, b.rgb, smoothstep(0.35, 1.5, k)), 1.0); }`, this.u);
  private readonly down = new Pass(`uniform sampler2D uIn; uniform vec2 uPx; out vec4 o; void main() { vec3 s = texture(uIn, uv).rgb * 4.0; for (int i = 0; i < 4; i++) s += texture(uIn, uv + uPx * vec2(i % 2 == 0 ? -1.0 : 1.0, i < 2 ? -1.0 : 1.0)).rgb; o = vec4(s / 8.0, 1.0); }`, this.u);
  private readonly up = new Pass(`uniform sampler2D uIn, uAdd; uniform vec2 uPx; out vec4 o; void main() { vec3 s = vec3(0.0); for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) s += texture(uIn, uv + uPx * vec2(x, y)).rgb * (x == 0 ? 2.0 : 1.0) * (y == 0 ? 2.0 : 1.0); o = vec4(texture(uAdd, uv).rgb + s / 16.0, 1.0); }`, this.u);
  private readonly film = new Pass(`uniform sampler2D uIn, uAdd; uniform vec2 uSize; uniform float uTime, uGlow, uExposure, uVeilAt, uCool; uniform vec4 uVeil; out vec4 o;
    float soft_(vec2 p) { return 0.5 + 0.25 * sin(p.x * 3.1 + 1.7 * sin(p.y * 2.3 + uVeilAt)) + 0.25 * sin(p.y * 2.7 - p.x * 1.4 + uVeilAt * 1.7); }
    // Keeps strong reds red and still rolls off what is bright (the Khronos neutral curve)
    vec3 tone(vec3 c) { float x = min(c.r, min(c.g, c.b)), f = x < 0.08 ? x - 6.25 * x * x : 0.04; c -= f; float p = max(c.r, max(c.g, c.b)); if (p < 0.76) return c; float d = 0.24, q = 1.0 - d * d / (p + d - 0.76); c *= q / p; return mix(c, vec3(q), 1.0 - 1.0 / (0.15 * (p - q) + 1.0)); }
    void main() { vec3 c = mix(texture(uIn, uv).rgb, texture(uAdd, uv).rgb / 5.0, uGlow) * uExposure; vec2 k = uv - 0.5; { float g = dot(c, vec3(0.35, 0.5, 0.15)); c = mix(c, vec3(c.r * 0.86, c.g * 0.98 + 0.05 * g, c.b * 1.04 + 0.055 * g), uCool); } vec2 w = k * vec2(uSize.x / uSize.y, 1.0); c = mix(c, uVeil.rgb * (0.45 + 1.1 * soft_(w * 1.4 + vec2(uVeilAt * 1.3, uVeilAt * 0.4))), smoothstep(0.0, 1.0, uVeil.a)); c *= 1.0 - 0.55 * smoothstep(0.30, 0.95, length(k * vec2(1.0, 0.8)) * 1.25); c = tone(max(c, 0.0)); c = mix(c * 12.92, 1.055 * pow(max(c, 1e-5), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
      float g = fract(sin(dot(gl_FragCoord.xy + fract(uTime) * 61.0, vec2(12.9898, 78.233))) * 43758.5453) - 0.5; o = vec4(c + g * 0.022, 1.0); }`, this.u);

  private whole = target(1, 1);
  size(w: number, h: number) { this.u.uSize.value.set(w, h); this.whole.setSize(w, h); this.half.setSize(w >> 1, h >> 1); this.blurred.setSize(w >> 1, h >> 1); this.bright.forEach((t, i) => t.setSize(Math.max(2, w >> (i + 1)), Math.max(2, h >> (i + 1)))); this.glow.forEach((t, i) => t.setSize(Math.max(2, w >> (i + 1)), Math.max(2, h >> (i + 1)))); }
  draw(gl: THREE.WebGLRenderer, picture: THREE.Texture, time: number, to: THREE.WebGLRenderTarget | null = null) {
    const u = this.u; u.uSharp.value = picture; u.uTime.value = time;
    this.shrink.draw(gl, this.half); u.uHalf.value = this.half.texture; this.gather.draw(gl, this.blurred); u.uSoft.value = this.blurred.texture; this.mixing.draw(gl, this.whole);
    let from = this.whole; for (const t of this.bright) { u.uIn.value = from.texture; u.uPx.value.set(1 / from.width, 1 / from.height); this.down.draw(gl, t); from = t; }
    for (let i = this.glow.length - 1; i >= 0; i--) { u.uIn.value = from.texture; u.uAdd.value = this.bright[i].texture; u.uPx.value.set(1 / from.width, 1 / from.height); this.up.draw(gl, this.glow[i]); from = this.glow[i]; }
    u.uIn.value = this.whole.texture; u.uAdd.value = from.texture; this.film.draw(gl, to);
  }
  dispose() { [this.half, this.blurred, this.whole, ...this.bright, ...this.glow, this.shrink, this.gather, this.mixing, this.down, this.up, this.film].forEach((x) => x.dispose()); }
}
