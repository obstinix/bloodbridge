import * as THREE from 'three';
import { cells } from './cells';
import { Crowd } from './crowd';
import { Lens } from './lens';
import { target, type Uniforms } from './pass';
import { Stir } from './stir';
import { vessel } from './vessel';
import { wall } from './wall';

/** Chapter 1: inside the vessel, drifting with the blood. The same places and lamps as `inside()` in tools/blender/film.py. */
export class Inside {
  readonly gl: THREE.WebGLRenderer; readonly camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.05, 160); readonly stir = new Stir(); readonly crowd: Crowd; readonly lens = new Lens(); time = 0;
  private readonly scene = new THREE.Scene(); private readonly rear = new THREE.Scene(); private picture = target(1, 1, { depthBuffer: true, samples: 4 }); private behind = target(1, 1, { depthBuffer: true, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  private readonly u: Uniforms; private readonly eye = new THREE.Vector3(-1.6, 0.2, 0); private readonly look = new THREE.Vector3(-1.95, 0.22, -5);

  constructor(canvas: HTMLCanvasElement, count = 1850) {
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' }); this.gl.autoClear = false; this.gl.toneMapping = THREE.NoToneMapping; this.gl.outputColorSpace = THREE.LinearSRGBColorSpace;
    const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, -z), path = vessel([v(0, 0, -14), v(0, 0, 0), v(0.6, 0.4, 14), v(4.5, 1, 28), v(13, 1.4, 40), v(26, 1.4, 48)]);
    const lamp = path.place(0.74), near = path.place(0.48).add(new THREE.Vector3(3.2, 3.0, 0));
    this.u = { uPath: { value: path.map }, uStart: { value: -14 }, uLength: { value: path.length }, uRadius: { value: 5.2 }, uView: { value: new THREE.Matrix4() }, uProj: { value: new THREE.Matrix4() }, uEye: { value: this.eye }, uLamp: { value: lamp }, uLamp2: { value: near }, uKey: { value: v(-3.2, 3.4, -3) }, uHaze: { value: new THREE.Vector3(0.36, 0.022, 0.012) }, uMist: { value: new THREE.Vector4(8, 44, 0.78, 0) }, uGone: { value: 0 }, uTime: { value: 0 }, uShown: { value: 1e9 }, uBehind: { value: this.behind.texture }, uScreen: { value: new THREE.Vector2() } };
    this.crowd = new Crowd(count, { uPath: this.u.uPath, uStart: this.u.uStart, uLength: this.u.uLength, uRadius: this.u.uRadius }, [-18, path.length - 17]);
    this.scene.add(wall(this.u), cells(this.crowd, this.u)); this.rear.add(wall(this.u, 140, 72));
    for (let i = 0; i < 220; i++) this.move(1 / 30);
  }

  size(w: number, h: number, ratio: number) {
    this.gl.setPixelRatio(ratio); this.gl.setSize(w, h, false); const W = Math.round(w * ratio), H = Math.round(h * ratio); this.picture.setSize(W, H); this.behind.setSize(W >> 1, H >> 1); this.lens.size(W, H); this.u.uScreen.value.set(W, H);
    this.camera.aspect = w / h; this.camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(18 / 26 / Math.max(16 / 9, w / h))); this.camera.updateProjectionMatrix();
  }

  private move(dt: number) {
    this.time += dt; const t = this.time, c = this.camera;
    // Carried by the blood: a slow, uneven drift that never stops, and never tips more than three degrees
    c.position.copy(this.eye.set(-1.6 + 0.22 * Math.sin(t * 0.31), 0.2 + 0.16 * Math.sin(t * 0.43 + 1), 0.12 * Math.sin(t * 0.9)));
    c.lookAt(this.look.x + 0.30 * Math.sin(t * 0.23), this.look.y + 0.14 * Math.sin(t * 0.37 + 2), this.look.z); c.rotateZ(-0.028 + 0.018 * Math.sin(t * 0.27)); c.updateMatrixWorld();
    this.u.uView.value.copy(c.matrixWorldInverse); this.u.uProj.value.copy(c.projectionMatrix); this.u.uTime.value = t; this.u.uGone.value += dt * 1.05;
    const u = this.crowd.u; u.uView.value.copy(c.matrixWorldInverse); u.uProj.value.copy(c.projectionMatrix); u.uEye.value.copy(c.position); u.uStir.value = this.stir.map;
    this.stir.step(this.gl, dt, c.aspect); u.uStir.value = this.stir.map; this.crowd.step(this.gl, dt);
  }

  frame(dt: number) {
    this.move(Math.min(dt, 1 / 24)); const gl = this.gl;
    gl.setRenderTarget(this.behind); gl.clear(); gl.render(this.rear, this.camera); gl.setRenderTarget(this.picture); gl.clear(); gl.render(this.scene, this.camera); this.lens.draw(gl, this.picture.texture, this.time);
  }
  dispose() { this.stir.dispose(); this.crowd.dispose(); this.lens.dispose(); this.picture.dispose(); this.behind.dispose(); this.gl.dispose(); }
}
