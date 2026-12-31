import * as THREE from 'three';
import { One } from './one';
import { Pass, target, type Uniforms } from './pass';

const HOMES: [number, number, number, number][] = [[-0.03, 0.33, 0, 1], [0.13, -0.10, -0.18, 0.78], [-0.12, -0.45, 0.05, 0.86]];
/** The small window in a donor card: three living cells in the donor's group. They lag behind when the card is tilted, because they float. */
export class Chamber {
  private readonly gl: THREE.WebGLRenderer; private readonly scene = new THREE.Scene(); private readonly camera = new THREE.PerspectiveCamera(20, 0.62, 0.1, 40); private readonly cells: One[]; private readonly u: Uniforms; private readonly picture = target(1, 1, { depthBuffer: true, samples: 4 }); private readonly room: THREE.DataTexture; private readonly show: Pass;
  private time = 4; private readonly tilt = { x: 0, y: 0, vx: 0, vy: 0, dx: 0, dy: 0 };
  constructor(canvas: HTMLCanvasElement) {
    this.gl = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false, premultipliedAlpha: false }); this.gl.outputColorSpace = THREE.LinearSRGBColorSpace; this.gl.setClearColor(0, 0);
    const px = new Float32Array(16 * 4); for (let i = 0; i < 16; i++) px.set([0.62 + 0.3 * (i >> 2) / 3, 0.30 + 0.16 * (i >> 2) / 3, 0.22 + 0.12 * (i >> 2) / 3, 1], i * 4); this.room = new THREE.DataTexture(px, 4, 4, THREE.RGBAFormat, THREE.FloatType); this.room.needsUpdate = true;
    const v = (x: number, y: number, z: number) => ({ value: new THREE.Vector3(x, y, z) });
    this.u = { uView: { value: new THREE.Matrix4() }, uProj: { value: new THREE.Matrix4() }, uEye: v(0, 0, 4.6), uTime: { value: 0 }, uLamp: v(2.5, 3, -6), uLamp2: v(-3.4, 2.6, 2.4), uKey: v(1.4, 2.4, 4.4), uPower: v(0.22, 0.52, 2.6), uAir: { value: 0 }, uHaze: v(0.4, 0.1, 0.08), uMist: { value: new THREE.Vector4(50, 90, 0, 0) }, uBehind: { value: this.room }, uScreen: { value: new THREE.Vector2(1, 1) } };
    this.cells = HOMES.map(() => { const c = new One(this.u, 150); this.scene.add(c.group); return c; }); this.camera.position.z = 4.6; this.camera.updateMatrixWorld();
    this.show = new Pass(`uniform sampler2D uIn; out vec4 o; void main() { vec4 c = texture(uIn, uv); vec3 x = c.rgb * 1.05; float p = max(x.r, max(x.g, x.b)); if (p > 0.76) { float q = 1.0 - 0.0576 / (p - 0.52); x *= q / p; } x = mix(x * 12.92, 1.055 * pow(max(x, 1e-5), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, x)); o = vec4(x / max(min(c.a, 1.0), 0.02) * min(c.a, 1.0), clamp(c.a, 0.0, 1.0)); }`, { uIn: { value: this.picture.texture } });
  }
  size(w: number, h: number, ratio: number) { this.gl.setPixelRatio(ratio); this.gl.setSize(w, h, false); this.picture.setSize(Math.round(w * ratio), Math.round(h * ratio)); this.u.uScreen.value.set(w * ratio, h * ratio); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); }
  group(name: string, now = false) { for (const c of this.cells) { c.want[0] = name.includes('A') ? 1 : 0; c.want[1] = name.includes('B') ? 1 : 0; c.want[2] = name.includes('+') ? 1 : 0; if (now) c.step(9); } }
  lean(x: number, y: number) { this.tilt.x = x; this.tilt.y = y; }
  frame(dt: number) {
    const t = this.time += dt, k = this.tilt; k.vx += ((k.x - k.dx) * 26 - k.vx * 5) * dt; k.vy += ((k.y - k.dy) * 26 - k.vy * 5) * dt; k.dx += k.vx * dt; k.dy += k.vy * dt;
    this.u.uView.value.copy(this.camera.matrixWorldInverse); this.u.uProj.value.copy(this.camera.projectionMatrix); this.u.uTime.value = t;
    this.cells.forEach((c, i) => { const [x, y, z, s] = HOMES[i]; c.u.uPlace.value.set(x + 0.02 * Math.sin(t * 0.5 + i * 2) - k.dx * 0.10, y + 0.03 * Math.sin(t * 0.37 + i * 3) + k.dy * 0.10, z); c.u.uOneSize.value = s * 0.80; c.u.uOneSoft.value = 0.14 * Math.sin(t * 0.4 + i * 1.7); const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.55 + i * 0.5 + 0.22 * Math.sin(t * 0.23 + i) + k.vy * 0.25, 0.3 - i * 0.55 + 0.25 * Math.sin(t * 0.19 + i * 2) + k.vx * 0.25, t * 0.08 * (i % 2 ? -1 : 1))); c.u.uSpin.value.set(q.x, q.y, q.z, q.w); c.step(dt); });
    this.gl.setRenderTarget(this.picture); this.gl.clear(); this.gl.render(this.scene, this.camera); this.show.draw(this.gl, null);
  }
  /** Shaders first, without holding up the page. */
  async prepare() { this.gl.setRenderTarget(this.picture); const ready = this.gl.compileAsync(this.scene, this.camera).catch(() => {}); this.gl.setRenderTarget(null); await ready; }
  dispose() { this.cells.forEach((c) => c.dispose()); this.picture.dispose(); this.room.dispose(); this.show.dispose(); this.gl.dispose(); }
}
