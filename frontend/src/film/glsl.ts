/** Shader parts that every pass shares. One unit is 10 micrometres. */
export const HEAD = /* glsl */ `precision highp float; precision highp int; precision highp sampler2D;`;

export const FULL = `${HEAD}
in vec3 position; out vec2 uv;
void main() { uv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

export const NOISE = /* glsl */ `
// From whole numbers, because a sine runs out of digits for the later cells and they would gather in bands
float hash(float n) { uint x = floatBitsToUint(n + 0.137); x = ((x >> 16) ^ x) * 0x45d9f3bu; x = ((x >> 16) ^ x) * 0x45d9f3bu; x = (x >> 16) ^ x; return float(x >> 8) / 16777216.0; }
vec2 hash2(vec2 p) { p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))); return fract(sin(p) * 43758.5453); }
vec3 hash3(vec3 p) { p = vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)), dot(p, vec3(113.5, 271.9, 124.6))); return -1.0 + 2.0 * fract(sin(p) * 43758.5453); }
float noise(vec3 p) {
  vec3 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
  #define G(o) dot(hash3(i + o), f - o)
  return mix(mix(mix(G(vec3(0,0,0)), G(vec3(1,0,0)), u.x), mix(G(vec3(0,1,0)), G(vec3(1,1,0)), u.x), u.y), mix(mix(G(vec3(0,0,1)), G(vec3(1,0,1)), u.x), mix(G(vec3(0,1,1)), G(vec3(1,1,1)), u.x), u.y), u.z);
}`;

/**
 * The vessels. All of them share one middle line, read from a texture, and stand beside each other. A cell lives at
 * (distance along, sideways, up) in its own vessel. `uHero` is the vessel that later comes close, is touched, sealed and cut.
 */
export const VESSEL = /* glsl */ `
uniform sampler2D uPath; uniform float uStart, uLength, uPulse, uArch, uGone; uniform int uHero; uniform vec3 uOff[8], uAway; uniform float uRad[8]; uniform vec4 uSeal, uDent;
float gap(int v, float s) { return v == uHero ? smoothstep(uSeal.x, uSeal.x + 0.5, s) * smoothstep(uSeal.y, uSeal.y - 0.5, s) : 0.0; }
void frame(int v, float s, out vec3 c, out vec3 d, out vec3 a, out vec3 b) {
  float t = clamp((s - uStart) / uLength, 0.0, 1.0) * float(textureSize(uPath, 0).x - 1); int i = int(t); float f = t - float(i); int j = min(i + 1, textureSize(uPath, 0).x - 1);
  c = mix(texelFetch(uPath, ivec2(i, 0), 0).xyz, texelFetch(uPath, ivec2(j, 0), 0).xyz, f) + uOff[v];
  d = normalize(mix(texelFetch(uPath, ivec2(i, 1), 0).xyz, texelFetch(uPath, ivec2(j, 1), 0).xyz, f));
  a = normalize(mix(texelFetch(uPath, ivec2(i, 2), 0).xyz, texelFetch(uPath, ivec2(j, 2), 0).xyz, f));
  b = cross(d, a);
  if (uHero >= 0) { float n = 1.0 - smoothstep(52.0, 84.0, s); c += b * n * (1.9 * sin(s * 0.075 + 0.4) + 0.12 * sin(s * 0.17 + float(v) * 2.1) + 0.06 * sin(s * 0.41 + float(v) * 4.3)) + a * n * 0.35 * sin(s * 0.09 + float(v) * 1.9); }
  if (v == uHero && s > uSeal.x && s < uSeal.y) { float g = (s - uSeal.x) / (uSeal.y - uSeal.x); c += uAway; float w = sin(3.14159 * g); c.y += uArch * w * w; d = normalize(d + vec3(0.0, uArch * 2.0 * 3.14159 / (uSeal.y - uSeal.x) * w * cos(3.14159 * g), 0.0)); b = cross(d, a); }
}
float radius(int v, float s) {
  float R = uRad[v] * (1.0 + 0.055 * sin(s * 0.13 + float(v) * 1.7) + 0.022 * sin(s * 0.31 + 1.0 + float(v)) + 0.022 * pow(0.5 + 0.5 * sin(uPulse * 5.6 - s * 0.10), 3.0));
  if (v == uHero) { float p = (s - uSeal.x) / 1.3, q = (s - uSeal.y) / 1.3; R *= 1.0 - max(uSeal.z * max(exp(-p * p), exp(-q * q)), 0.36 * uGone * gap(v, s)); }
  return R;
}`;

/** The light: three lamps with their strength, a glow that hangs in the plasma, haze, and what the chapter does to the colour. */
export const LIGHT = /* glsl */ `
uniform vec3 uLamp, uLamp2, uKey, uHaze, uPower; uniform vec4 uMist; uniform float uAir;
const vec3 WARM = vec3(1.0, 0.44, 0.22), SOFT = vec3(1.0, 0.52, 0.36), WHITE = vec3(1.0, 0.76, 0.66);
float mist(float d) { float m = clamp((d - uMist.x) / (uMist.y - uMist.x), 0.0, 1.0); return m * m * uMist.z; }
// The lamp round the bend lights the plasma between us and it, so the vessel opens up into a glow
vec3 air(vec3 col, vec3 dir, vec3 eye, float d) { float g = max(dot(dir, normalize(uLamp - eye)), 0.0), m = mist(d); vec3 haze = uHaze * (0.55 + 0.45 * g * g) + (vec3(1.15, 0.30, 0.15) * 0.34 * pow(g, 9.0) + vec3(1.7, 0.95, 0.70) * 1.5 * pow(g, 90.0)) * uAir; return mix(col, haze, m); }
// One pixel that is not a number would grow into a black block in the blur, so none may leave a shader
vec4 sound(vec3 c, float d) { return any(isnan(c)) || any(isinf(c)) ? vec4(uHaze, d) : vec4(clamp(c, 0.0, 40.0), d); }
float ggx(float nh, float r) { float a = r * r, k = nh * nh * (a * a - 1.0) + 1.0; return a * a / (3.1416 * k * k); }`;
