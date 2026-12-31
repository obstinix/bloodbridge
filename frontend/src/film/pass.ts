import * as THREE from 'three';
import { FULL, HEAD } from './glsl';

const triangle = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
const camera = new THREE.Camera();

export type Uniforms = Record<string, THREE.IUniform>;

/** Every pass that is made while `made` is an array is noted in it, so a film can have all its shaders ready before it needs one. */
export const making: { made?: Pass[] } = {};

/** One shader that covers a whole target. */
export class Pass {
  readonly material: THREE.RawShaderMaterial;
  private readonly scene = new THREE.Scene();
  constructor(fragment: string, readonly uniforms: Uniforms) {
    this.material = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: FULL, fragmentShader: `${HEAD}\nin vec2 uv;\n${fragment}`, uniforms, depthTest: false, depthWrite: false });
    const m = new THREE.Mesh(triangle, this.material); m.frustumCulled = false; this.scene.add(m); making.made?.push(this);
  }
  draw(gl: THREE.WebGLRenderer, to: THREE.WebGLRenderTarget | null) { gl.setRenderTarget(to); gl.render(this.scene, camera); }
  ready(gl: THREE.WebGLRenderer) { return gl.compileAsync(this.scene, camera); }
  dispose() { this.material.dispose(); }
}

/** Two targets that take turns, so a pass can read what it wrote last time. */
export class Pair {
  constructor(public now: THREE.WebGLRenderTarget, public next: THREE.WebGLRenderTarget) {}
  swap() { [this.now, this.next] = [this.next, this.now]; }
  dispose() { this.now.dispose(); this.next.dispose(); }
}

export const target = (w: number, h: number, o: THREE.RenderTargetOptions = {}) =>
  new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false, ...o });
