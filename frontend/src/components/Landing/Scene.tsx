'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber';
import { BufferAttribute, BufferGeometry, Color, DoubleSide, InstancedBufferAttribute, InstancedMesh, LatheGeometry, LinearSRGBColorSpace, Mesh, NoToneMapping, PerspectiveCamera, ShaderMaterial, Vector2, Vector3, Vector4, type Group } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { GROUPS } from '@/lib/format';
import { cellFragment, cellVertex, poolFragment, poolVertex, streamFragment, streamVertex, wetFragment, wetVertex } from './shaders';
import { BAND, source, stage } from './stage';
import { script, sheet } from './timeline';

const base = process.env.NEXT_PUBLIC_BASE_PATH ?? '';
const FILES = ['cell', 'arch', 'mark'].map((n) => `${base}/models/${n}.glb`);
const FOV = 35, AWAY = 10, TALL = 2 * AWAY * Math.tan((FOV * Math.PI) / 360); // how much of the world the window shows from the camera's first place
const PIECES = 150; // steps along each ribbon

/** The drop: a point above, a ball below, turned on a lathe. */
function dropShape() {
  const points: Vector2[] = [], r = 0.72, joint = 0.62;
  for (let i = 0; i <= 46; i++) { const a = -Math.PI / 2 + (i / 46) * (Math.PI / 2 + joint); points.push(new Vector2(Math.max(0.0001, r * Math.cos(a)), r * Math.sin(a) - 0.4)); }
  const from = points.at(-1)!, slope = new Vector2(-Math.sin(joint), Math.cos(joint)), tip = new Vector2(0.0001, 1.10), k = 0.52;
  for (let i = 1; i <= 50; i++) { const t = i / 50, s = 1 - t, c1 = from.clone().addScaledVector(slope, k), c2 = new Vector2(0.13, 0.86); points.push(new Vector2(Math.max(0.0001, s ** 3 * from.x + 3 * s * s * t * c1.x + 3 * s * t * t * c2.x + t ** 3 * tip.x), s ** 3 * from.y + 3 * s * s * t * c1.y + 3 * s * t * t * c2.y + t ** 3 * tip.y)); }
  return new LatheGeometry(points, 96);
}
/** Eight flat strips in one piece. The shader puts them where they belong. */
function ribbons() {
  const seats: number[] = [], index: number[] = [], sides = 6;
  for (let g = 0; g < 8; g++) for (let i = 0; i <= PIECES; i++) for (let s = 0; s <= sides; s++) {
    const at = seats.length / 3;
    seats.push(g, i / PIECES, (s / sides) * 2 - 1);
    if (i < PIECES && s < sides) index.push(at, at + 1, at + sides + 1, at + 1, at + sides + 2, at + sides + 1);
  }
  const shape = new BufferGeometry();
  shape.setAttribute('position', new BufferAttribute(new Float32Array(seats.length), 3));
  shape.setAttribute('aSeat', new BufferAttribute(new Float32Array(seats), 3));
  shape.setIndex(index);
  return shape;
}
const wet = (deep: string, rim: string, glow: number, sheen = 0) => new ShaderMaterial({ vertexShader: wetVertex, fragmentShader: wetFragment, transparent: true, uniforms: { uTime: { value: 0 }, uRipple: { value: 0 }, uPress: { value: 0 }, uStretch: { value: 0 }, uTouch: { value: new Vector3() }, uDeep: { value: new Color(deep).convertLinearToSRGB() }, uRim: { value: new Color(rim).convertLinearToSRGB() }, uAlpha: { value: 1 }, uGlow: { value: glow }, uSheen: { value: sheen } } });
/** Moves towards a value at the same pace on every screen. */
const ease = (from: number, to: number, dt: number, pace: number) => from + (to - from) * (1 - Math.exp(-dt * pace));

function Story({ count, slow, ready }: { count: number; slow: () => void; ready: () => void }) {
  const { camera, size, gl } = useThree();
  const [cellFile, archFile, markFile] = useLoader(GLTFLoader, FILES);
  const drop = useRef<Mesh>(null), arch = useRef<Mesh>(null), mark = useRef<Group>(null), small = useRef<Mesh>(null), pool = useRef<Mesh>(null), cells = useRef<InstancedMesh>(null), strips = useRef<Mesh>(null);
  const now = useRef({ at: stage.position, flow: 0, press: 0, frames: 0, spent: 0, shown: false, x: 0, y: 0 });

  const kit = useMemo(() => {
    const find = (file: typeof cellFile, name?: string) => { let found: BufferGeometry | undefined; file.scene.traverse((o) => { if (o instanceof Mesh && (!name || o.name === name)) found ??= o.geometry; }); return found!; };
    const path = { uSource: { value: new Vector3() }, uLane: { value: GROUPS.map(() => new Vector2()) }, uShare: { value: [...stage.shares] }, uLit: { value: Array(8).fill(1) as number[] }, uArch: { value: new Vector4() }, uBand: { value: 1 }, uMorph: { value: 0 }, uWide: { value: 0.12 }, uTime: { value: 0 }, uGrow: { value: 0 }, uAlpha: { value: 1 } };
    return {
      path, dropShape: dropShape(), ribbons: ribbons(), cell: find(cellFile), arch: find(archFile), body: find(markFile, 'body'), small: find(markFile, 'drop'),
      dropSkin: wet('#1d0408', '#e8233f', 0.75), archSkin: wet('#160508', '#a5182f', 0.2), bodySkin: wet('#22060c', '#e0243f', 0.4, 1), smallSkin: wet('#7a1022', '#f0304c', 0.75),
      streamSkin: new ShaderMaterial({ vertexShader: streamVertex, fragmentShader: streamFragment, uniforms: path, transparent: true, depthWrite: false, side: DoubleSide }),
      cellSkin: new ShaderMaterial({ vertexShader: cellVertex, fragmentShader: cellFragment, uniforms: { ...path, uAlpha: { value: 1 }, uFlow: { value: 0 }, uArrive: { value: 0 }, uRest: { value: new Vector3() } }, transparent: true }),
      poolSkin: new ShaderMaterial({ vertexShader: poolVertex, fragmentShader: poolFragment, uniforms: { uTime: { value: 0 }, uRing: { value: 0 }, uAlpha: { value: 0 } }, transparent: true, depthWrite: false }),
    };
  }, [cellFile, archFile, markFile]);
  // Each cell's own numbers. The same every time, so the picture is composed rather than random.
  const crowd = useMemo(() => {
    let seed = 11; const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const shape = kit.cell.clone(), a = new Float32Array(count * 4), b = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) { a.set([i % 8, random(), Math.floor(i / 8) / (count / 8), 0.026 + random() ** 2 * 0.042], i * 4); b.set([random() + random() - 1, random() + random() - 1, random(), random()], i * 4); }
    shape.setAttribute('aSeed', new InstancedBufferAttribute(a, 4)); shape.setAttribute('aDrift', new InstancedBufferAttribute(b, 4));
    return shape;
  }, [kit, count]);
  useEffect(() => () => crowd.dispose(), [crowd]);
  useEffect(() => () => { Object.values(kit).forEach((k) => { if (k instanceof BufferGeometry || k instanceof ShaderMaterial) k.dispose(); }); useLoader.clear(GLTFLoader, FILES); }, [kit]);

  useFrame((_, step) => {
    const dt = Math.min(0.05, step), s = now.current, p = kit.path, phone = size.width <= 900, wide = TALL * (size.width / size.height);
    const X = (f: number) => (f - 0.5) * wide, Y = (f: number) => (0.5 - f) * TALL;
    // Scrolling comes in jumps. The story follows a little behind, without them.
    s.at = Math.abs(stage.position - s.at) < 0.0005 ? stage.position : ease(s.at, stage.position, dt, 7);
    sheet.sequence.position = Math.min(4, Math.max(0, s.at));
    const cam = script.camera.value, d = script.drop.value, f = script.flow.value, m = script.mark.value, veil = script.veil.value.alpha;
    s.flow += dt * f.speed;
    const time = (p.uTime.value += dt);

    // What the page says: where its lines end, how full each group is, which ones to pick out
    const from = source(size.width);
    p.uSource.value.set(X(from.x), Y(from.y), 0);
    stage.lanes.forEach((l, i) => p.uLane.value[i].set(X(l.x) + 0.05, Y(l.y)));
    const reach = [stage.arch.rx * wide, stage.arch.ry * TALL], band = Math.min(reach[0], reach[1]) * BAND;
    p.uArch.value.set(X(stage.arch.x), Y(stage.arch.y), reach[0], reach[1]);
    p.uBand.value = band;
    p.uWide.value = Math.min(0.155, TALL * 0.024) * (phone ? 0.72 : 1);
    GROUPS.forEach((g, i) => {
      p.uShare.value[i] = ease(p.uShare.value[i], stage.shares[i], dt, 2.2);
      p.uLit.value[i] = ease(p.uLit.value[i], !stage.lit || stage.lit.includes(g) ? 1 : 0, dt, 8);
    });
    p.uMorph.value = f.morph; p.uGrow.value = f.grow; p.uAlpha.value = f.alpha * veil;
    strips.current!.visible = f.grow > 0.001 && f.alpha > 0.01;
    kit.cellSkin.uniforms.uFlow.value = s.flow; kit.cellSkin.uniforms.uArrive.value = f.arrive;
    kit.cellSkin.uniforms.uAlpha.value = Math.max(f.alpha, f.arrive * (phone ? 1 - 0.7 * Math.min(1, Math.max(0, (s.at - 3.02) / 0.12)) : 1)) * veil;
    cells.current!.visible = f.grow > 0.001;

    // The drop
    const big = d.size * (phone ? TALL * 0.212 : Math.min(TALL * 0.415, wide * 0.24)), start = phone ? [X(0.75), Y(0.345)] : [X(0.765), Y(0.475)], end = [X(from.x), Y(from.y) + big * 0.5];
    s.x = ease(s.x, stage.pointer.on ? stage.pointer.x : 0, dt, 4); s.y = ease(s.y, stage.pointer.on ? stage.pointer.y : 0, dt, 4);
    drop.current!.position.set(start[0] + (end[0] - start[0]) * d.travel, start[1] + (end[1] - start[1]) * d.travel + Math.sin(time * 0.7) * 0.03 * (1 - d.travel), 0.2);
    drop.current!.rotation.set(-s.y * 0.10, s.x * 0.22 + time * 0.05, -s.x * 0.05);
    drop.current!.scale.setScalar(Math.max(0.0001, big));
    drop.current!.visible = d.size > 0.01;
    // Its surface ripples out from the point nearest the pointer
    const at = drop.current!.position, touch = kit.dropSkin.uniforms.uTouch.value as Vector3;
    touch.set((s.x * wide * 0.5 - at.x) / big, (s.y * TALL * 0.5 - at.y) / big, 0.7);
    const over = Math.hypot(touch.x, touch.y) < 1.5 && stage.pointer.on;
    s.press = ease(s.press, over ? 1 : 0, dt, 3);
    touch.clampLength(0, 0.95).applyAxisAngle(new Vector3(0, 1, 0), -drop.current!.rotation.y);
    const skin = kit.dropSkin.uniforms; skin.uTime.value = time; skin.uRipple.value = d.ripple; skin.uPress.value = s.press; skin.uStretch.value = d.stretch;

    // The bridge beneath the streams
    const b = script.bridge.value.alpha; arch.current!.visible = b > 0.01;
    arch.current!.position.set(p.uArch.value.x, p.uArch.value.y - (phone ? 0 : 0.08), 0); arch.current!.scale.set(reach[0], reach[1], Math.min(reach[0], reach[1])); kit.archSkin.uniforms.uAlpha.value = b * veil;

    // The mark, ten behind where the bridge stood
    const far = -AWAY + 0.6, tall = phone ? TALL * 0.44 : Math.min(TALL * 0.74, wide * 0.42);
    // On a phone the list passes over the mark, so the mark steps back
    const shown = m.alpha * (phone ? 1 - 0.78 * Math.min(1, Math.max(0, (s.at - 3.02) / 0.12)) : 1);
    mark.current!.visible = m.alpha > 0.01;
    mark.current!.position.set(phone ? 0 : X(0.755), phone ? Y(0.3) : Y(0.47), far); mark.current!.scale.setScalar(tall); mark.current!.rotation.y = m.turn + s.x * 0.12;
    small.current!.position.y = m.fall * 0.34; small.current!.scale.setScalar(m.fall > 0.98 ? 0.0001 : 1);
    kit.bodySkin.uniforms.uAlpha.value = shown * veil; kit.smallSkin.uniforms.uAlpha.value = shown * veil;
    const poolSkin = kit.poolSkin.uniforms; poolSkin.uTime.value = time; poolSkin.uRing.value = m.ring; poolSkin.uAlpha.value = shown * veil;
    (kit.cellSkin.uniforms.uRest.value as Vector3).copy(mark.current!.position);

    camera.position.set(cam.x + s.x * 0.10, cam.y + s.y * 0.06, cam.z);
    camera.lookAt(cam.x, cam.y + cam.lookY, cam.z - AWAY);

    // The words are shown at once, the scene when its first frame is truly there
    if (!s.shown && ++s.frames > 2) { s.shown = true; s.frames = 0; ready(); }
    else if (s.shown && step < 0.5) { s.spent += step; if (++s.frames === 90) { if (s.spent / 90 > 1 / 38) slow(); s.frames = 0; s.spent = 0; } }
  });
  useEffect(() => { const c = camera as PerspectiveCamera; c.fov = FOV; c.near = 0.1; c.far = 60; c.updateProjectionMatrix(); }, [camera, size]);
  useEffect(() => { gl.setClearColor(new Color().setRGB(8 / 255, 8 / 255, 8 / 255), 1); }, [gl]);

  return (
    <>
      <mesh ref={arch} geometry={kit.arch} material={kit.archSkin} renderOrder={1} />
      <mesh ref={strips} geometry={kit.ribbons} material={kit.streamSkin} frustumCulled={false} renderOrder={2} />
      <instancedMesh key={count} ref={cells} args={[crowd, kit.cellSkin, count]} frustumCulled={false} renderOrder={3} />
      <mesh ref={drop} geometry={kit.dropShape} material={kit.dropSkin} renderOrder={4} />
      <group ref={mark}>
        <mesh geometry={kit.body} material={kit.bodySkin} renderOrder={5} />
        <mesh ref={small} geometry={kit.small} material={kit.smallSkin} renderOrder={6} />
        <mesh ref={pool} material={kit.poolSkin} position={[0, -0.53, 0.05]} rotation={[-Math.PI / 2 + 0.16, 0, 0]} scale={0.72}><circleGeometry args={[1, 64]} /></mesh>
      </group>
    </>
  );
}

/** Rests in a hidden tab and once the story is over. */
function useAwake() {
  const [awake, setAwake] = useState(true);
  useEffect(() => {
    const look = () => setAwake(!document.hidden && stage.position < 3.99);
    addEventListener('scroll', look, { passive: true }); document.addEventListener('visibilitychange', look);
    return () => { removeEventListener('scroll', look); document.removeEventListener('visibilitychange', look); };
  }, []);
  return awake;
}

export default function Scene({ ready, fail }: { ready: () => void; fail: () => void }) {
  const phone = innerWidth <= 900, awake = useAwake();
  const [count, setCount] = useState(phone ? 400 : 1504);
  const [dpr, setDpr] = useState(Math.min(1.5, devicePixelRatio));
  // Fewer cells first, then fewer pixels. If that is not enough, the picture is the better choice.
  const tries = useRef(0);
  const slow = () => { tries.current++; if (tries.current <= 2) setCount((n) => Math.max(160, Math.round((n * 0.5) / 8) * 8)); else if (tries.current === 3) setDpr(1); else if (tries.current > 5 && !new URLSearchParams(location.search).has('scene')) fail(); };

  useEffect(() => {
    const fine = matchMedia('(hover: hover) and (pointer: fine)');
    const move = (e: PointerEvent) => { if (e.pointerType === 'touch' || !fine.matches) return; stage.pointer = { x: (e.clientX / innerWidth) * 2 - 1, y: 1 - (e.clientY / innerHeight) * 2, on: true }; };
    const leave = () => { stage.pointer.on = false; };
    addEventListener('pointermove', move, { passive: true }); document.documentElement.addEventListener('pointerleave', leave);
    return () => { removeEventListener('pointermove', move); document.documentElement.removeEventListener('pointerleave', leave); leave(); };
  }, []);
  useEffect(() => {
    // The editor for the timeline. Only in development, and only when asked for.
    if (process.env.NODE_ENV === 'development' && new URLSearchParams(location.search).has('studio')) void import('@theatre/studio').then((s) => s.default.initialize());
  }, []);

  return (
    <Canvas dpr={dpr} frameloop={awake ? 'always' : 'never'} camera={{ fov: FOV, position: [0, 0, AWAY], near: 0.1, far: 60 }} gl={{ antialias: !phone, alpha: false, powerPreference: 'high-performance', toneMapping: NoToneMapping, outputColorSpace: LinearSRGBColorSpace }} style={{ pointerEvents: 'none' }}
      onCreated={({ gl }) => gl.domElement.addEventListener('webglcontextlost', (e) => { e.preventDefault(); fail(); })}>
      <React.Suspense fallback={null}><Story count={count} slow={slow} ready={ready} /></React.Suspense>
    </Canvas>
  );
}
