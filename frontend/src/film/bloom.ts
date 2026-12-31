import * as THREE from 'three';
import { NOISE, VESSEL } from './glsl';
import { Pair, Pass, target, type Uniforms } from './pass';

/**
 * What a touch leaves in the blood: a cloud held on a sheet along the vessel (far along, and across). The flow carries it,
 * faster in the middle than at the wall, so it stretches and thins by itself. The pointer's swirl moves it too.
 */
export class Bloom {
  private readonly pair = new Pair(target(384, 48), target(384, 48)); private readonly pass: Pass; readonly u: Uniforms;
  constructor(vessel: Uniforms, readonly from: number, readonly to: number, readonly half: number) {
    this.u = { ...vessel, uOld: { value: null }, uDt: { value: 0 }, uTime: { value: 0 }, uSource: { value: new THREE.Vector4(0, 0, 0, 0) }, uSpeed: { value: 2.3 }, uKeep: { value: 1 }, uBox: { value: new THREE.Vector3(from, to, half) } };
    this.pass = new Pass(`${NOISE}${VESSEL} uniform sampler2D uOld; uniform float uDt, uTime, uSpeed, uKeep; uniform vec4 uSource; uniform vec3 uBox; out vec4 o;
      void main() { float s = mix(uBox.x, uBox.y, uv.x), x = (uv.y * 2.0 - 1.0) * uBox.z, R = radius(max(uHero, 0), s), e = min(1.0, abs(x) / max(R, 0.1));
        vec2 v = vec2(uSpeed * (0.95 - 0.86 * e * e), 0.0) + 0.55 * vec2(noise(vec3(s * 0.5 - uTime * 0.6, x * 0.8, uTime * 0.3)), noise(vec3(s * 0.5 - uTime * 0.6 + 9.0, x * 0.8, uTime * 0.3)));
        vec2 size = vec2(uBox.y - uBox.x, uBox.z * 2.0); float c = texture(uOld, uv - v * uDt / size).r; vec2 px = 1.0 / vec2(384.0, 48.0); float round_ = (texture(uOld, uv + vec2(px.x, 0)).r + texture(uOld, uv - vec2(px.x, 0)).r + texture(uOld, uv + vec2(0, px.y)).r + texture(uOld, uv - vec2(0, px.y)).r) * 0.25;
        c = mix(c, round_, min(0.5, uDt * 0.8)); float d = length(vec2(s - uSource.x, x - uSource.y)); c += uSource.z * uDt * exp(-d * d / (uSource.w * uSource.w)); o = vec4(clamp(c * uKeep * smoothstep(1.06, 0.92, e), 0.0, 1.0)); }`, this.u);
  }
  get map() { return this.pair.now.texture; }
  step(gl: THREE.WebGLRenderer, dt: number) { this.u.uOld.value = this.pair.now.texture; this.u.uDt.value = dt; this.u.uTime.value += dt; this.pass.draw(gl, this.pair.next); this.pair.swap(); }
  /** The cloud itself, as a pale veil inside the vessel. */
  dispose() { this.pair.dispose(); this.pass.dispose(); }
}
