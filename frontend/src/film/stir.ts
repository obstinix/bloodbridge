import * as THREE from 'three';
import { Pair, Pass, target } from './pass';

const W = 160, H = 90;

/**
 * The pointer stirs a small flat fluid laid over the picture. It swirls, spreads and dies away by itself, and the cells
 * are carried by it, so they part around a finger and close again behind it.
 */
export class Stir {
  private readonly flow = new Pair(target(W, H), target(W, H));
  private readonly press = new Pair(target(W, H), target(W, H));
  private readonly gap = target(W, H);
  private readonly from = new THREE.Vector2(); private readonly to = new THREE.Vector2(); private seen = false; private force = 0;
  private readonly u = { uFlow: { value: null as THREE.Texture | null }, uPress: { value: null as THREE.Texture | null }, uGap: { value: this.gap.texture }, uDt: { value: 0 }, uAspect: { value: 1 }, uFrom: { value: new THREE.Vector2() }, uTo: { value: new THREE.Vector2() }, uForce: { value: 0 } };
  private readonly move = new Pass(`uniform sampler2D uFlow; uniform float uDt, uAspect, uForce; uniform vec2 uFrom, uTo; out vec4 o;
    void main() { vec2 v = texture(uFlow, uv - texture(uFlow, uv).xy * uDt).xy * exp(-uDt * 0.38);
      vec2 k = vec2(uAspect, 1.0), a = uFrom * k, b = uTo * k, p = uv * k, ab = b - a; float t = clamp(dot(p - a, ab) / max(dot(ab, ab), 1e-6), 0.0, 1.0), d = length(p - a - ab * t);
      vec2 push = (uTo - uFrom) / max(uDt, 0.004); float w = exp(-d * d / 0.0090) * uForce;
      // The middle is dragged along, and what stands in the way is parted to both sides
      v += (push * 0.85 - v) * w * min(1.0, uDt * 16.0) * step(1e-5, dot(ab, ab)) + (p - b) / k * exp(-dot(p - b, p - b) / 0.010) * uForce * uDt * 46.0;
      o = vec4(clamp(v, -2.5, 2.5), 0.0, 1.0); }`, this.u);
  private readonly spread = new Pass(`uniform sampler2D uFlow; out vec4 o; void main() { vec2 e = 1.0 / vec2(${W}.0, ${H}.0); o = vec4(0.5 * (texture(uFlow, uv + vec2(e.x, 0)).x - texture(uFlow, uv - vec2(e.x, 0)).x) * ${W}.0 + 0.5 * (texture(uFlow, uv + vec2(0, e.y)).y - texture(uFlow, uv - vec2(0, e.y)).y) * ${H}.0); }`, this.u);
  private readonly solve = new Pass(`uniform sampler2D uPress, uGap; out vec4 o; void main() { vec2 e = 1.0 / vec2(${W}.0, ${H}.0); o = vec4((texture(uPress, uv + vec2(e.x, 0)).x + texture(uPress, uv - vec2(e.x, 0)).x + texture(uPress, uv + vec2(0, e.y)).x + texture(uPress, uv - vec2(0, e.y)).x - texture(uGap, uv).x * 0.0001) * 0.25); }`, this.u);
  // Only part of the pressure is taken off. A flat sheet that could not be squeezed at all would not open a gap.
  private readonly settle = new Pass(`uniform sampler2D uFlow, uPress; out vec4 o; void main() { vec2 e = 1.0 / vec2(${W}.0, ${H}.0), g = 0.5 * vec2((texture(uPress, uv + vec2(e.x, 0)).x - texture(uPress, uv - vec2(e.x, 0)).x) * ${W}.0, (texture(uPress, uv + vec2(0, e.y)).x - texture(uPress, uv - vec2(0, e.y)).x) * ${H}.0); o = vec4(texture(uFlow, uv).xy - g * 0.62, 0.0, 1.0); }`, this.u);

  get map() { return this.flow.now.texture; }

  /** Where the pointer is, from 0 to 1 with 0 at the bottom, or nothing when it has left. */
  point(x: number, y: number) { this.to.set(x, y); if (!this.seen) { this.from.copy(this.to); this.seen = true; } this.force = 1; }
  leave() { this.force = 0; this.seen = false; }

  /** How often the pressure is evened out. Fewer rounds make a coarser swirl. */
  rounds = 14;
  step(gl: THREE.WebGLRenderer, dt: number, aspect: number) {
    const u = this.u; u.uDt.value = dt; u.uAspect.value = aspect; u.uFrom.value.copy(this.from); u.uTo.value.copy(this.to); this.from.copy(this.to);
    u.uForce.value += (this.force - u.uForce.value) * Math.min(1, dt * 6);
    u.uFlow.value = this.flow.now.texture; this.move.draw(gl, this.flow.next); this.flow.swap(); u.uFlow.value = this.flow.now.texture;
    this.spread.draw(gl, this.gap);
    for (let i = 0; i < this.rounds; i++) { u.uPress.value = this.press.now.texture; this.solve.draw(gl, this.press.next); this.press.swap(); }
    u.uPress.value = this.press.now.texture; this.settle.draw(gl, this.flow.next); this.flow.swap();
  }
  dispose() { [this.flow, this.press, this.gap, this.move, this.spread, this.solve, this.settle].forEach((x) => x.dispose()); }
}
