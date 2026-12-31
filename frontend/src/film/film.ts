import * as THREE from 'three';
import { Bloom } from './bloom';
import { Cells, moods } from './cells';
import { Crowd } from './crowd';
import { Lens } from './lens';
import { One } from './one';
import { making, target, type Pass, type Uniforms } from './pass';
import { INSIDE, isPhone, outside, view, WORLD, type Shot, type View } from './shots';
import { Stir } from './stir';
import { story } from './story';
import { enlarged, plane, tissue, tubes } from './tubes';
import { vessel, vesselUniforms } from './vessel';
import { relief, wall } from './wall';

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const step = (x: number, a: number, b: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** Values along the story, eased between their marks. */
const line = (p: number, ...marks: [number, number][]) => { if (p <= marks[0][0]) return marks[0][1]; for (let i = 1; i < marks.length; i++) if (p < marks[i][0]) return mix(marks[i - 1][1], marks[i][1], step(p, marks[i - 1][0], marks[i][0])); return marks[marks.length - 1][1]; };
const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export const OPEN = 2.5; // the radius of the chosen vessel once it has come close
const HALF = WORLD.top - WORLD.bendAt, TURN = (Math.PI / 2) * WORLD.bend, SEAL: [number, number] = [HALF + TURN + WORLD.sealFrom, HALF + TURN + WORLD.sealTo], END = HALF + TURN + 60, SETTLE = 50; // steps until the cells of the second world have found their places
export const FLOOR = WORLD.bendAt - WORLD.bend;
const GAP = 1.55;

/** Radii and places of the eight vessels. The gaps between them are even, so none can touch another. */
export function row(shares: number[]) {
  const r = shares.map((s) => 0.40 + 1.62 * clamp(s)), gap = (31 - r.reduce((n, x) => n + 2 * x, 0)) / 7, x: number[] = []; let at = -15.5;
  r.forEach((k, i) => { x[i] = at + k; at += 2 * k + Math.max(0.9, Math.min(gap, 2.4)); }); const middle = (x[0] - r[0] + x[7] + r[7]) / 2; return { r, x: x.map((k) => k - middle) };
}

export interface Lane { x: number; w: number }
export interface Speed { fps: number; cells: number; ratio: number }

export class Film {
  readonly gl: THREE.WebGLRenderer; readonly camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.05, 400); readonly stir: Stir; readonly lens: Lens; private readonly passes: Pass[] = [];
  /** The number this frame was drawn with. The words on the page read the same one. */
  p = -1; time = 0; private w = 1; private h = 1; private ratio = 1;
  private picture = target(1, 1, { depthBuffer: true, samples: 4 }); private behind = target(1, 1, { depthBuffer: true, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  private readonly relief: ReturnType<typeof relief>; private readonly a; private readonly b; private readonly shapes = { r: [] as number[], x: [] as number[] }; private shots: Shot[] = []; private key = '';
  private readonly forward = new Array<number>(8).fill(0); private readonly light = new Array<number>(8).fill(1); private touch = -1; private readonly spot = { s: HALF - 14, x: 0, y: 1 }; private dent = 0; private drag = 0; private worldNow = -1; private warmed = 0; private gone = false;
  after?: (p: number, dt: number) => void; tier = 1; /** Shots of their own for a part of the film that runs somewhere else. */ own?: Shot[];

  constructor(canvas: HTMLCanvasElement, private readonly scale: { row: number; open: number; inside: number; msaa: number; care?: number }) {
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' }); this.gl.autoClear = false; this.gl.toneMapping = THREE.NoToneMapping; this.gl.outputColorSpace = THREE.LinearSRGBColorSpace;
    making.made = this.passes; this.stir = new Stir(); this.lens = new Lens(); this.picture.samples = scale.msaa; this.relief = relief(this.gl); this.a = this.first(); this.b = this.second(); making.made = undefined; const care = scale.care ?? 1; this.a.cells.care = this.b.cells.care = care; if (care < 1) { this.lens.u.uTaps.value.set(20, 14); this.stir.rounds = 7; }
  }

  private light_(): Uniforms { return { uView: { value: new THREE.Matrix4() }, uProj: { value: new THREE.Matrix4() }, uEye: { value: v3() }, uLamp: { value: v3() }, uLamp2: { value: v3() }, uKey: { value: v3() }, uPower: { value: v3(1, 1, 1) }, uAir: { value: 1 }, uHaze: { value: v3(0.36, 0.022, 0.012) }, uMist: { value: new THREE.Vector4(8, 44, 0.78, 0) }, uGoneBy: { value: 0 }, uTime: { value: 0 }, uBehind: { value: this.behind.texture }, uScreen: { value: new THREE.Vector2() }, uRelief: { value: this.relief.map.texture } }; }

  /** The first world: inside one vessel. The same places and lamps as `inside()` in tools/blender/film.py. */
  private first() {
    const v = (x: number, y: number, z: number) => v3(x, y, -z), path = vessel([v(0, 0, -14), v(0, 0, 0), v(0.6, 0.4, 14), v(4.5, 1, 28), v(13, 1.4, 40), v(26, 1.4, 48)]);
    const ves = vesselUniforms(path, -14, [5.2]), mood = moods(), u: Uniforms = { ...this.light_(), ...ves, ...mood };
    u.uLamp.value.copy(path.place(0.74)); u.uLamp2.value.copy(path.place(0.48).add(v3(3.2, 3, 0))); u.uKey.value.copy(v(-3.2, 3.4, -3)); mood.uBloom.value = this.stir.map;
    const crowd = new Crowd([{ from: -18, to: path.length - 17, count: Math.round(1900 * this.scale.inside) }], ves, 5.6), cells = new Cells(crowd, u, path), one = new One(u);
    const scene = new THREE.Scene(), rear = new THREE.Scene(); scene.add(wall(u), cells.group, one.group); rear.add(wall(u, 140, 72));
    crowd.u.uKeep.value.set(0, 0, -11, 1.25); return { u, crowd, cells, scene, rear, one };
  }

  /** The second world: eight vessels side by side, one of which bends away below, is touched, tested, sealed and crossed. */
  private second() {
    const pts = [v3(0, WORLD.top), v3(0, 20), v3(0, 0), v3(0, WORLD.bendAt)]; for (let i = 1; i <= 6; i++) { const t = (i / 6) * (Math.PI / 2); pts.push(v3(WORLD.bend * (1 - Math.cos(t)), WORLD.bendAt - WORLD.bend * Math.sin(t))); }
    for (const x of [30, 50, 70, WORLD.bend + WORLD.run]) pts.push(v3(x, FLOOR));
    const path = vessel(pts, v3(0, 0, 1), 768), ves = vesselUniforms(path, 0, new Array<number>(8).fill(1)); ves.uHero.value = story.group; ves.uSeal.value.set(SEAL[0], SEAL[1], 0, 0);
    const mood = moods(), bloom = new Bloom(ves, HALF - 34, SEAL[1] + 8, 3.2); mood.uBloomAt.value.set(bloom.from, bloom.to, bloom.half, 0);
    const u: Uniforms = { ...this.light_(), ...ves, ...mood, uMilk: { value: 1 }, uLow: { value: v3() }, uHigh: { value: v3() }, uVeins: { value: 1 } };
    const crowd = new Crowd(Array.from({ length: 8 }, () => ({ from: 6, to: 74, count: Math.round((8600 * this.scale.row) / 8) })), ves, OPEN + 0.4, { from: HALF - 34, to: END, count: Math.round(5400 * this.scale.open) }, 620);
    u.uSpans = crowd.u.uSpans; u.uExtra = crowd.u.uExtra; crowd.u.uGap.value = 0.5; crowd.u.uTouch = u.uTouch; u.uEnds = crowd.u.uEnds;
    const cells = new Cells(crowd, u, path); cells.lights = u.uLight.value as number[]; const back = tissue(u), scene = new THREE.Scene(), rear = new THREE.Scene(); scene.add(enlarged(u), tubes(u), cells.group, plane(u)); rear.add(back);
    crowd.u.uBody.value = 0; return { u, crowd, cells, scene, rear, bloom };
  }

  size(w: number, h: number, ratio: number) {
    this.w = w; this.h = h; this.ratio = ratio; this.gl.setPixelRatio(ratio); this.gl.setSize(w, h, false); const W = Math.round(w * ratio), H = Math.round(h * ratio); this.picture.setSize(W, H); this.behind.setSize(W >> 2, H >> 2); this.lens.size(W, H);
    for (const x of [this.a, this.b]) x.u.uScreen.value.set(W, H);
  }

  /** Points the camera. The middle of the lens moves sideways, so the subject lands in its own part of the window. */
  private see(v: View, aspect = this.w / this.h) {
    const c = this.camera, t = this.time; c.position.set(...v.eye); const far = c.position.distanceTo(v3(...v.at)), k = far * v.tan * 0.03 * Math.min(1, aspect);
    // Carried by the blood: a slow, uneven drift that never stops
    c.position.x += k * (1.1 * Math.sin(t * 0.31) + 0.4 * Math.sin(t * 0.73)); c.position.y += k * (0.8 * Math.sin(t * 0.43 + 1) + 0.3 * Math.sin(t * 0.9));
    c.up.set(0, 1, 0); c.lookAt(v.at[0] + k * 0.9 * Math.sin(t * 0.23), v.at[1] + k * 0.5 * Math.sin(t * 0.37 + 2), v.at[2]); c.rotateZ(v.roll + 0.010 * Math.sin(t * 0.27)); c.updateMatrixWorld();
    const P = c.projectionMatrix, n = 0.05, f = 400; P.set(1 / (v.tan * aspect), 0, -v.shift[0], 0, 0, 1 / v.tan, -v.shift[1], 0, 0, 0, -(f + n) / (f - n), (-2 * f * n) / (f - n), 0, 0, -1, 0); c.projectionMatrixInverse.copy(P).invert();
    this.lens.u.uFocus.value = v.focus; this.lens.u.uOpen.value = (v.open * 0.3894) / v.tan;
  }
  private tell(...us: Uniforms[]) { for (const u of us) { u.uView.value.copy(this.camera.matrixWorldInverse); u.uProj.value.copy(this.camera.projectionMatrix); u.uEye.value.copy(this.camera.position); u.uTime.value = this.time; if (u.uStir) u.uStir.value = this.stir.map; } }

  /** The chosen vessel, and the shots that follow it. */
  private arrange() {
    const { r, x } = row(story.shares); this.shapes.r = r; this.shapes.x = x; const k = `${story.group}|${r.map((n) => n.toFixed(3)).join()}`; if (k === this.key) return; this.key = k;
    this.shots = outside(x[story.group], r[story.group]); const u = this.b.u; u.uHero.value = story.group; this.b.bloom.u.uHero.value = story.group;
    // As many cells as there is room for, and a shortage is not only narrow but lonely
    const want = r.map((n, i) => Math.PI * n * n * 68 * (0.09 + 2.6 * story.shares[i] ** 2 + 0.45 * story.shares[i])), all = want.reduce((a, b) => a + b, 0), room = this.b.crowd.count - this.b.crowd.extra.count - this.b.crowd.germs; this.b.crowd.share(want.map((n) => Math.max(5, (n * Math.min(1, room / all)))));
  }

  /** Someone touched the blood at this place in the window, or nobody did and it happens by itself. */
  touchAt(x?: number, y?: number) {
    if (this.touch >= 0) return; const u = this.b.u, hx = this.shapes.x[story.group];
    let wx = hx + 0.4, wy = -4.2 + 0; if (x !== undefined && y !== undefined) { const o = this.camera.position, d = v3(x * 2 - 1, 1 - y * 2, 0.5).unproject(this.camera).sub(o), t = (WORLD.forward - o.z) / d.z; wx = o.x + d.x * t; wy = o.y + d.y * t; }
    const s = WORLD.top - wy, lat = clamp(-(wx - hx - this.sway(story.group, wy)), -OPEN * 0.8, OPEN * 0.8); this.spot.s = s; this.spot.x = lat; this.touch = 0; this.dent = 1; story.touched = true; u.uDent.value.set(s, Math.asin(clamp(lat / OPEN, -1, 1)), 0, 1.15);
  }
  /** Is this place in the window on the vessel that can be touched? */
  onVessel(x: number, y: number) { const c = this.camera, o = c.position, d = v3(x * 2 - 1, 1 - y * 2, 0.5).unproject(c).sub(o), t = (WORLD.forward - o.z) / d.z, wx = o.x + d.x * t; const wy = o.y + d.y * t; return Math.abs(wx - this.shapes.x[story.group] - this.sway(story.group, wy)) < OPEN * 1.15; }
  restore() { this.touch = -1; story.touched = false; this.b.bloom.u.uKeep.value = 0; }

  /** Where a place in the world is in the window, from 0 to 1. */
  at(x: number, y: number, z: number): [number, number] { const q = v3(x, y, z).project(this.camera); return [q.x * 0.5 + 0.5, 0.5 - q.y * 0.5]; }
  /** How far the bend of the row moves a vessel sideways at a height. The same lines as in `frame` in glsl.ts. */
  private sway(i: number, y: number) { const s = WORLD.top - y; return -(1.9 * Math.sin(s * 0.075 + 0.4) + 0.12 * Math.sin(s * 0.17 + i * 2.1)) * (1 - step(s, 52, 84)); }
  /** The eight vessels in the window: the middle and half the width of each, at one height. */
  lanes(y = 0): Lane[] { return this.shapes.x.map((x0, i) => { const x = x0 + this.sway(i, y), z = this.forward[i], a = this.at(x, y, z)[0], b = this.at(x + this.shapes.r[i], y, z)[0]; return { x: a, w: Math.abs(b - a) }; }); }
  /** A place on the sealed stretch, from 0 at its start to 1 at its end, and above or below the vessel. */
  onSeal(k: number, up = 0): [number, number] { return this.at(this.shapes.x[story.group] + WORLD.bend + mix(WORLD.sealFrom, WORLD.sealTo, k), FLOOR + up, WORLD.forward); }

  private drive(p: number, dt: number) {
    const t = this.time;
    if (p < 2) {
      const { u, crowd, one } = this.a; crowd.u.uDrift.value = line(p, [0, 1.05], [0.9, 1.25], [1.3, 1.5], [1.8, 1.4], [2, 0.6]); u.uGoneBy.value += dt * crowd.u.uDrift.value; crowd.u.uClear.value = 1 - step(p, 0.5, 0.95); crowd.u.uBody.value = line(p, [0, 2.3], [0.9, 2.3], [1.2, 3.7], [1.75, 3.7], [1.9, 3.4], [1.96, 1.2]); crowd.u.uSpeed.value = 2.3; crowd.u.uStirK.value = mix(1, 0.6, step(p, 1, 1.3));
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.86 + 0.18 * Math.sin(t * 0.21) + (p - 1.5) * 0.4, -0.30 + 0.24 * Math.sin(t * 0.17 + 1) + (p - 1.5) * 0.6, t * 0.06)); one.u.uSpin.value.set(q.x, q.y, q.z, q.w); one.u.uOneSoft.value = 0.12 + 0.10 * Math.sin(t * 0.55); one.u.uPlace.value.set(0.10 * Math.sin(t * 0.4), 0.08 * Math.sin(t * 0.53 + 1), -11); const g = ['O', 'O', 'A', 'A', 'B', 'B', 'AB', 'AB'][story.group];
      const up = step(p, 0.9, 1.12) > 0.5; one.want[0] = up && g.includes('A') ? 1 : 0; one.want[1] = up && g.includes('B') ? 1 : 0; one.want[2] = up && story.group % 2 ? 1 : 0; one.step(dt); const w = step(p, 0.6, 1.15);
      u.uPower.value.set(1, mix(1, 1.7, w), mix(1, 2.6, w)); u.uLamp2.value.set(mix(this.near.x, 2.6, w), mix(this.near.y, 2.4, w), mix(this.near.z, -14.5, w)); u.uKey.value.set(mix(-3.2, -3.0, w), mix(3.4, 2.4, w), mix(3, -7.6, w));
      this.lens.u.uVeil.value.set(0.20, 0.007, 0.008, step(p, 1.90, 2.0) * 0.96); this.lens.u.uCool.value = 0; return;
    }
    const { u, crowd, bloom } = this.b, hero = story.group, near = step(p, 2.84, 3.22), others = 1 - step(p, 3.0, 3.24) * 0.72 - step(p, 3.4, 3.95) * 0.28, picking = step(p, 2.1, 2.3) * (1 - step(p, 2.8, 2.95));
    for (let i = 0; i < 8; i++) {
      const f = picking * (story.over === i ? 3.4 : 0), l = i === hero ? 1 - (1 - (story.lit[i] ? 1 : 0.42)) * picking : others * (1 - (1 - (story.lit[i] ? 1 : 0.42)) * picking);
      this.forward[i] += (f - this.forward[i]) * Math.min(1, dt * 7); this.light[i] += (l - this.light[i]) * Math.min(1, dt * 9); if (p > 2.95) this.light[i] = l;
      (u.uOff.value as THREE.Vector3[])[i].set(this.shapes.x[i], 0, i === hero ? mix(this.forward[i], WORLD.forward, near) : this.forward[i] - near * 5); (u.uRad.value as number[])[i] = i === hero ? mix(this.shapes.r[i], OPEN, near) : this.shapes.r[i]; (u.uLight.value as number[])[i] = this.light[i];
    }
    u.uExtra.value.w = step(p, 2.98, 3.3); const slow = line(p, [3, 2.2], [3.9, 2.0], [4.2, 0.95], [4.9, 0.8], [5.2, 1.9], [6, 2.6]); crowd.u.uSpeed.value = slow; crowd.u.uGap.value = mix(0.56, 0.64, near); crowd.u.uStirK.value = 1;
    // The touch: a dent that springs back, a cloud, and bacteria. It happens by itself if the story goes on without it
    if (p > 3.66 && this.touch < 0) this.touchAt(); if (p < 2.7 && this.touch >= 0) this.restore();
    if (this.touch >= 0) this.touch += dt; // It spreads with time, and further with every bit of scrolling, so it can be watched or passed by
    const reach = this.touch < 0 ? 0 : Math.min(60, this.touch * 2.6 + 34 * clamp((p - 3.62) / 0.5)); u.uSick.value.set(this.spot.s, this.spot.s + reach, this.touch < 0 ? 0 : Math.min(1, this.touch * 1.4) * (1 - step(p, 4.16, 4.3))); u.uTouch.value.set(this.spot.s, this.spot.x, this.touch, OPEN * 0.55); this.dent *= Math.exp(-dt * 1.5); (u.uDent.value as THREE.Vector4).z = this.touch < 0 ? 0 : 0.95 * Math.exp(-this.touch * 1.3) * (1 - Math.exp(-this.touch * 14)) * (1 + 0.35 * Math.cos(this.touch * 9)) + 0.10;
    bloom.u.uSpeed.value = slow; bloom.u.uSource.value.set(this.spot.s, this.spot.x, this.touch < 0 ? 0 : 4.2 * Math.exp(-this.touch * 0.45) + 0.5, 0.85); if (this.touch >= 0) bloom.u.uKeep.value = 1; else bloom.u.uKeep.value = Math.exp(-dt * 3); bloom.step(this.gl, dt); u.uBloom.value = bloom.map;
    // The test, the seal, and the gap that is left. All of it follows the scroll, so it runs backwards too
    const scan = line(p, [4.22, SEAL[0] - 7], [4.72, SEAL[1] + 5]); u.uScan.value.set(p < 4.22 ? SEAL[0] - 7 : SEAL[0] - 7 + (SEAL[1] - SEAL[0] + 12) * clamp((p - 4.22) / 0.46), step(p, 4.14, 4.24) * (1 - step(p, 4.66, 4.74))); void scan;
    u.uSpoiled.value = step(p, 4.2, 4.62) * 0.55 + step(p, 4.66, 4.8) * 0.45; u.uSeal.value.z = 0.96 * step(p, 4.66, 4.8) * (1 - 0.625 * step(p, 5.02, 5.2)); const away = step(p, 4.8, 5.0), gone = p >= 5; u.uAway.value.set(0, gone ? 0 : -7.5 * away, gone ? 0 : -13 * away); u.uAwayFade.value = step(p, 4.88, 5.0); u.uGone.value = gone ? 1 : 0; u.uArch.value = gone ? 5.8 : 0;
    u.uFront.value = SEAL[0] + (SEAL[1] - SEAL[0] + 6) * (story.crossing ? step(p, 5.06, 5.46) : 0.12);
    // The lamps go with the camera. Each chapter has its own light: warm, then cool, then nearly none
    const at = view(this.own ?? this.shots, p, this.w, this.h).at; u.uLamp.value.set(at[0] + 28, at[1] + 26, -40); u.uLamp2.value.set(at[0] - 30, at[1] + 9, 16); u.uKey.value.set(at[0] + 6, at[1] + 22, 34); const cool = Math.max(step(p, 3.7, 4.3) * (1 - step(p, 4.95, 5.2)), (this.touch < 0 ? 0 : Math.min(1, this.touch / 2.2)) * 0.85 * step(p, 3.1, 3.3) * (1 - step(p, 4.9, 5.2))), dark = step(p, 4.95, 5.25), touchCool = this.touch < 0 ? 0 : Math.min(1, this.touch / 1.6) * step(p, 3.1, 3.3) * (1 - step(p, 4.9, 5.2));
    u.uPower.value.set(line(p, [2, 17], [2.8, 16], [3.2, 9], [4.2, 8], [5.2, 9]), line(p, [2, 25], [2.8, 24], [3.2, 17], [4.2, 20], [5.2, 17]), line(p, [2, 22], [3.2, 34], [4.2, 70], [5.2, 26])); u.uAir.value = 0; u.uMilk.value = line(p, [2.0, 9], [2.08, 4], [2.3, 0.92], [3.2, 0.82], [5, 0.86]);
    u.uLow.value.set(mix(mix(0.040, 0.013, cool), 0.010, dark), mix(mix(0.0016, 0.0052, cool), 0.0016, dark), mix(mix(0.0024, 0.0066, cool), 0.0032, dark)); u.uHigh.value.set(mix(mix(0.25, 0.066, cool), 0.105, dark), mix(mix(0.0085, 0.028, cool), 0.0070, dark), mix(mix(0.0070, 0.030, cool), 0.0066, dark)); u.uVeins.value = 1.7 - near * 0.7;
    const far = this.camera.position.distanceTo(v3(...at)); u.uMist.value.set(far + 3, far + 70, 0.55, 0); u.uHaze.value.copy(u.uLow.value).multiplyScalar(3).add(u.uHigh.value.clone().multiplyScalar(0.12));
    this.lens.u.uCool.value = Math.max(cool, touchCool) * 0.55; this.lens.u.uVeil.value.set(0.20, 0.007, 0.008, p < 3 ? 0.96 * (1 - step(p, 1.99, 2.13)) : step(p, 6.0, 6.08));
  }
  private readonly near = v3();

  /** One small piece of the second world's first work in each frame of the first: shaders, then its cells find their places. Done all at once it would stop the picture for a second. */
  private warm() {
    const b = this.b, gl = this.gl; if (this.warmed >= SETTLE + 3) return; const n = this.warmed++;
    if (n === 0) { this.see(view(this.shots, 2.02, this.w, this.h)); b.crowd.u.uStir.value = this.stir.map; this.drive(2.02, 0); this.tell(b.u, b.crowd.u); return; }
    if (n <= SETTLE) { b.crowd.step(gl, 1 / 30); return; }
    // Then it is drawn twice where nobody sees it, the second time with its cells
    this.see(view(this.shots, 2.02, this.w, this.h)); this.tell(b.u, b.crowd.u); if (n === SETTLE + 1) b.cells.sort(gl, this.camera);
    gl.setRenderTarget(this.behind); gl.clear(); gl.render(b.rear, this.camera); gl.setRenderTarget(this.picture); gl.clear(); gl.render(b.scene, this.camera);
  }

  frame(p: number, dt: number) {
    if (this.near.lengthSq() === 0) this.near.copy(this.a.u.uLamp2.value); this.p = p; const d = Math.min(dt, 1 / 24), gl = this.gl; this.time += d; this.arrange(); if (p < 2) this.warm(); const second = p >= 2, x = second ? this.b : this.a;
    this.see(view(this.own ?? (second ? this.shots : INSIDE), p, this.w, this.h)); this.lens.u.uVeilAt.value = p * 9; this.drive(p, d); this.tell(x.u, x.crowd.u); this.stir.step(gl, d, this.w / this.h); x.crowd.u.uStir.value = this.stir.map;
    const fresh = this.worldNow !== (second ? 1 : 0); this.worldNow = second ? 1 : 0; for (let i = 0; i < (fresh && second ? Math.max(1, SETTLE + 1 - this.warmed) : 1); i++) x.crowd.step(gl, i ? 1 / 30 : d); x.cells.limit = this.tier; if (second) this.warmed = SETTLE + 3; x.cells.sort(gl, this.camera, fresh);
    gl.setRenderTarget(this.behind); gl.clear(); gl.render(x.rear, this.camera); gl.setRenderTarget(this.picture); gl.clear(); gl.render(x.scene, this.camera); this.lens.draw(gl, this.picture.texture, this.time);
    this.after?.(p, d);
  }
  get shown() { return (this.worldNow ? this.b : this.a).cells.shown; }
  /** Makes everything ready in small pieces, so the page never stops: the shaders, and then the cells find their places. `p` is where the film starts. */
  async prepare(p = 0) {
    this.arrange(); const gl = this.gl, breathe = () => new Promise<void>((r) => { setTimeout(r, 0); }), { crowd, u } = this.a;
    await Promise.all([...this.passes.map((x) => x.ready(gl)), this.a.crowd.ready(gl), this.b.crowd.ready(gl), ...[this.a.scene, this.a.rear, this.b.scene, this.b.rear].map((x) => gl.compileAsync(x, this.camera))]).catch(() => {});
    if (this.gone) return; this.relief.draw(); await breathe();
    if (p >= 2) { while (!this.gone && this.warmed < SETTLE + 3) { for (let i = 0; i < 6; i++) this.warm(); await breathe(); } return; }
    for (let i = 0; i < 160 && !this.gone; i++) { this.see(view(INSIDE, 0, 16, 9), 16 / 9); this.tell(u, crowd.u); crowd.u.uDrift.value = 1.05; crowd.u.uClear.value = 1; crowd.step(gl, 1 / 30); if (i % 8 === 7) await breathe(); }
  }
  phone() { return isPhone(this.w, this.h); }
  dispose() { this.gone = true; this.stir.dispose(); this.lens.dispose(); for (const x of [this.a, this.b]) { x.crowd.dispose(); x.cells.dispose(); x.scene.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); (m.material as THREE.Material | undefined)?.dispose?.(); }); } this.a.one.dispose(); this.b.bloom.dispose(); this.picture.dispose(); this.behind.dispose(); this.relief.map.dispose(); this.gl.dispose(); }
}
