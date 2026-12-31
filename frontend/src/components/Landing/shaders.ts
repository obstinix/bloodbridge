/**
 * Everything the scene draws, in GLSL. Colours are written as they should look on screen, and the renderer passes them on unchanged.
 * The streams and the cells share one function for where a stream runs, so a cell never leaves its stream.
 */
const PATH = /* glsl */ `
  uniform vec3 uSource;
  uniform vec2 uLane[8];
  uniform float uShare[8];
  uniform float uLit[8];
  uniform vec4 uArch;      // middle x, foot y, reach to the side, reach up
  uniform float uBand;     // thickness of the whole bridge
  uniform float uMorph;    // 0 eight streams, 1 one bridge
  uniform float uWide;     // the thickest a stream can be
  uniform float uTime;

  vec3 fall(float g, float t) {
    vec3 a = uSource + vec3((g - 3.5) * uWide * 0.32, 0.0, 0.0);
    vec3 d = vec3(uLane[int(g)], 0.0);
    vec3 b = vec3(a.x, mix(a.y, d.y, 0.72), 0.35);
    vec3 c = vec3(mix(d.x, a.x, 0.62), d.y, 0.25);
    float s = 1.0 - t;
    return s * s * s * a + 3.0 * s * s * t * b + 3.0 * s * t * t * c + t * t * t * d;
  }
  vec3 cross_(float g, float t) {
    float off = (g - 3.5) * uBand / 8.0, turn = 3.14159265 * (1.0 - t);
    return vec3(uArch.x + (uArch.z + off) * cos(turn), uArch.y + (uArch.w + off) * sin(turn), 0.24);
  }
  /** The near end of a stream joins the bridge first and the rest follows. */
  vec3 route(float g, float t) {
    float m = smoothstep(0.0, 1.0, uMorph * 1.7 - (1.0 - t) * 0.7);
    vec3 p = mix(fall(g, t), cross_(g, t), m);
    p.y += sin(t * 9.0 + g * 1.7 + uTime * 0.6) * 0.018 * (1.0 - m);
    return p;
  }
  float thick(float g) {
    float s = uShare[int(g)];
    // On the bridge the groups that suit a request run full, and the others shrink to a thread
    return mix(max(0.012, s * uWide), uBand / 8.0 * mix(0.05, 0.22 + 0.26 * s, uLit[int(g)]), uMorph);
  }
  vec3 tint(float g) {
    int i = int(g) / 2;
    vec3 c = i == 0 ? vec3(0.80, 0.10, 0.21) : i == 1 ? vec3(0.91, 0.62, 0.19) : i == 2 ? vec3(0.20, 0.62, 0.90) : vec3(0.64, 0.38, 0.94);
    return mix(c, vec3(0.80, 0.10, 0.21), uMorph * 0.45);
  }
`;

/** ── The surface of blood: nearly black, wet, with one thin crimson edge of light ── */
export const wetVertex = /* glsl */ `
  uniform float uTime, uRipple, uPress, uStretch;
  uniform vec3 uTouch;
  varying vec3 vNormal_, vEye;
  varying float vHigh;

  float swell(vec3 p) {
    float h = sin(p.y * 3.1 + uTime * 0.9) * 0.5 + sin(p.x * 4.3 - uTime * 0.7 + p.z * 2.0) * 0.35 + sin((p.x + p.y) * 7.0 + uTime * 1.3) * 0.12;
    float d = distance(p, uTouch);
    return (h * 0.012 + sin(d * 11.0 - uTime * 6.0) * exp(-d * 2.2) * 0.020 * uPress) * uRipple * smoothstep(1.08, 0.7, p.y); // the very tip stays sharp
  }
  vec3 shape(vec3 p, vec3 n) {
    vec3 q = p + n * swell(p);
    q.y -= uStretch * smoothstep(-0.2, 1.1, -q.y) * 0.8;
    q.xz *= 1.0 - uStretch * 0.22 * smoothstep(-0.4, 1.0, q.y);
    return q;
  }
  void main() {
    vec3 n = normalize(normal), side = normalize(abs(n.y) > 0.95 ? cross(n, vec3(1.0, 0.0, 0.0)) : cross(n, vec3(0.0, 1.0, 0.0))), up = cross(side, n);
    float e = 0.012;
    vec3 p = shape(position, n), a = shape(position + side * e, n), b = shape(position + up * e, n);
    vec3 bent = uRipple > 0.0 ? normalize(cross(a - p, b - p)) : n;
    if (dot(bent, n) < 0.0) bent = -bent;
    vec4 eye = modelViewMatrix * vec4(p, 1.0);
    vNormal_ = normalize(normalMatrix * bent);
    vEye = -eye.xyz;
    vHigh = position.y;
    gl_Position = projectionMatrix * eye;
  }
`;
export const wetFragment = /* glsl */ `
  uniform vec3 uDeep, uRim;
  uniform float uAlpha, uGlow, uSheen;
  varying vec3 vNormal_, vEye;
  varying float vHigh;

  /** A soft window of light, seen in the surface. */
  float window(vec3 r, vec3 at, vec2 size, float soft) {
    vec3 x = normalize(cross(vec3(0.0, 1.0, 0.0), at)), y = cross(at, x);
    float d = dot(r, at);
    if (d <= 0.0) return 0.0;
    vec2 q = abs(vec2(dot(r, x), dot(r, y)) / d) - size;
    return smoothstep(soft, 0.0, max(q.x, q.y));
  }
  void main() {
    vec3 n = normalize(vNormal_), v = normalize(vEye), r = reflect(-v, n);
    float edge = 1.0 - max(0.0, dot(n, v)), rim = pow(edge, 3.6);
    float side = 0.28 + 0.72 * smoothstep(-0.5, 0.85, dot(n, normalize(vec3(0.75, 0.35, -0.35)))) + 0.5 * smoothstep(0.2, 1.0, dot(n, normalize(vec3(-0.9, -0.25, -0.2))));
    vec3 c = uDeep * (0.55 + 0.6 * max(0.0, dot(n, normalize(vec3(0.3, 0.8, 0.6)))));
    c += uDeep * uGlow * (0.6 + 0.8 * smoothstep(0.4, -1.0, vHigh)) * pow(1.0 - edge, 1.5); // light that has passed through
    c += uRim * rim * side * 1.45;
    c += uRim * uSheen * smoothstep(-0.55, 0.5, vHigh) * 0.20; // a flat face still catches a little light from above
    c += vec3(1.0, 0.86, 0.86) * window(r, normalize(vec3(-0.62, 0.62, 0.48)), vec2(0.10, 0.46), 0.12) * (0.62 - 0.42 * uSheen);
    c += vec3(1.0, 0.45, 0.50) * window(r, normalize(vec3(0.86, 0.15, 0.42)), vec2(0.05, 0.60), 0.16) * 0.30;
    c += vec3(0.9, 0.30, 0.36) * window(r, normalize(vec3(-0.1, -0.9, 0.4)), vec2(0.7, 0.10), 0.3) * 0.14;
    gl_FragColor = vec4(c, uAlpha);
  }
`;

/** ── The eight streams: flat ribbons, lit as if they were round ── */
export const streamVertex = /* glsl */ `
  ${PATH}
  attribute vec3 aSeat; // which group, how far along, which side
  uniform float uGrow;
  varying float vT, vSide, vLit, vThick;
  varying vec3 vTint;
  void main() {
    float g = aSeat.x, t = aSeat.y;
    vec3 p = route(g, t), q = route(g, min(1.0, t + 0.004)), o = route(g, max(0.0, t - 0.004));
    vec2 along = normalize(q.xy - o.xy + 1e-5);
    float w = thick(g) * (1.0 + 0.10 * sin(t * 21.0 - uTime * 2.4 + g));
    // Round at the running end
    w *= sqrt(clamp((uGrow - t) / 0.03, 0.0, 1.0)) * mix(sqrt(clamp((1.0 - t) / 0.035, 0.0, 1.0)), 1.0, uMorph);
    p.xy += vec2(-along.y, along.x) * aSeat.z * w;
    vT = t; vSide = aSeat.z; vLit = uLit[int(g)]; vThick = w; vTint = tint(g);
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  }
`;
export const streamFragment = /* glsl */ `
  uniform float uTime, uAlpha, uMorph;
  varying float vT, vSide, vLit, vThick;
  varying vec3 vTint;
  void main() {
    if (vThick < 0.0005) discard;
    float round_ = sqrt(max(0.0, 1.0 - vSide * vSide)), edge = pow(1.0 - round_, 1.6);
    float run = sin(vT * 60.0 - uTime * 5.0 + vSide * 2.0) * 0.5 + sin(vT * 23.0 - uTime * 3.0) * 0.5;
    vec3 c = vTint * (0.20 + 0.10 * run * round_) + vTint * edge * 0.75;
    c += vec3(1.0, 0.92, 0.92) * smoothstep(0.16, 0.0, abs(vSide + 0.42 + run * 0.05)) * 0.30;
    c *= mix(mix(0.16, 0.5, uMorph), 1.25 + 0.35 * uMorph, vLit);
    float soft = smoothstep(1.0, 0.92, abs(vSide));
    gl_FragColor = vec4(c, uAlpha * soft * mix(0.55, 0.94, vLit));
  }
`;

/** ── The cells: one disc, drawn many times, each placed here and nowhere else ── */
export const cellVertex = /* glsl */ `
  ${PATH}
  attribute vec4 aSeed;  // which group, where it starts, how soon it is needed, size
  attribute vec4 aDrift; // place across the stream, depth, spin, speed
  uniform float uFlow, uGrow, uArrive;
  uniform vec3 uRest;
  varying vec3 vNormal_, vEye, vTint;
  varying float vLit, vFade;

  mat3 turn(vec3 axis, float a) {
    vec3 u = normalize(axis); float s = sin(a), c = cos(a), o = 1.0 - c;
    return mat3(o * u.x * u.x + c, o * u.x * u.y + u.z * s, o * u.z * u.x - u.y * s, o * u.x * u.y - u.z * s, o * u.y * u.y + c, o * u.y * u.z + u.x * s, o * u.z * u.x + u.y * s, o * u.y * u.z - u.x * s, o * u.z * u.z + c);
  }
  void main() {
    float g = aSeed.x, t = fract(aSeed.y + uFlow * (0.6 + aDrift.w * 0.8)), share = uShare[int(g)];
    // A stream with less blood in it has fewer cells
    float there = step(aSeed.z, share * 0.95 + 0.05) * smoothstep(0.0, 0.05, t) * smoothstep(1.0, 0.93, t) * step(t, uGrow);
    vec3 p = route(g, t);
    float w = thick(g) + 0.035;
    p += vec3(0.0, aDrift.x * w * 1.5, 0.12 + aDrift.y * 0.22);
    p.x += aDrift.y * w;
    // At the end a few drift about the mark, and the rest are gone
    float stays = step(aSeed.z, 0.14), a = aSeed.y * 6.2832 + uFlow * 0.7;
    vec3 rest = uRest + vec3(cos(a) * (2.5 + aDrift.x * 0.9), aDrift.y * 2.6 + sin(uFlow * 0.9 + aSeed.y * 9.0) * 0.14, sin(a) * 1.6 - 0.9);
    p = mix(p, rest, uArrive);
    float size = aSeed.w * mix(there * mix(1.0, mix(0.3, 1.0, uLit[int(g)]), uMorph), stays * 1.5, uArrive);
    mat3 m = turn(vec3(aDrift.x + 0.3, 1.0, aDrift.y), aDrift.z * 6.28 + uFlow * 9.0 * (0.4 + aDrift.w));
    vec4 eye = viewMatrix * vec4(p + m * position * size, 1.0);
    vNormal_ = mat3(viewMatrix) * (m * normal);
    vEye = -eye.xyz;
    vTint = mix(tint(g), vec3(0.80, 0.10, 0.21), uArrive);
    vLit = mix(uLit[int(g)], 1.0, uArrive);
    gl_Position = projectionMatrix * eye;
  }
`;
export const cellFragment = /* glsl */ `
  uniform float uAlpha;
  varying vec3 vNormal_, vEye, vTint;
  varying float vLit;
  void main() {
    vec3 n = normalize(vNormal_), v = normalize(vEye);
    if (dot(n, v) < 0.0) n = -n;
    float light = max(0.0, dot(n, normalize(vec3(-0.4, 0.8, 0.5)))), rim = pow(1.0 - max(0.0, dot(n, v)), 2.4);
    vec3 c = vTint * (0.16 + 0.62 * light) + vTint * rim * 0.7 + vec3(1.0, 0.85, 0.85) * pow(light, 22.0) * 0.4;
    c *= mix(0.2, 1.0, vLit);
    gl_FragColor = vec4(c, uAlpha);
  }
`;

/** ── Where the last drop lands: rings on dark water ── */
export const poolVertex = /* glsl */ `varying vec2 vAt; void main() { vAt = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
export const poolFragment = /* glsl */ `
  uniform float uTime, uRing, uAlpha;
  varying vec2 vAt;
  void main() {
    float d = length(vAt), front = uRing * 1.15, wave = sin((d - front) * 34.0) * exp(-abs(d - front) * 7.0) * smoothstep(1.0, 0.2, d) * step(0.001, uRing);
    float calm = sin(d * 26.0 - uTime * 1.6) * 0.10 * smoothstep(0.75, 0.0, d);
    float lift = max(0.0, wave + calm);
    vec3 c = vec3(0.80, 0.11, 0.21) * lift + vec3(0.17, 0.02, 0.045) * smoothstep(1.0, 0.0, d);
    gl_FragColor = vec4(c, uAlpha * smoothstep(1.0, 0.55, d));
  }
`;
