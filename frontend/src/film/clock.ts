import Lenis from 'lenis';

type Beat = (p: number, dt: number, now: number) => void;
const beats: [number, Beat][] = [];
export const LENGTHS = [1.3, 1.7, 1.8, 1.5, 1.6, 1.5, 1.5];
export const SCREENS = LENGTHS.reduce((a, b) => a + b, 0);

let lenis: Lenis | undefined, raf = 0, last = 0, users = 0;
let film: { top: number; height: number } | undefined;

export const clock = { p: 0, y: 0 };

export function place(screens: number) { let i = 0, left = Math.min(SCREENS, Math.max(0, screens)); while (i < LENGTHS.length - 1 && left > LENGTHS[i]) left -= LENGTHS[i++]; return i + Math.min(1, left / LENGTHS[i]); }
export function screens(p: number) { let sum = 0; const i = Math.min(LENGTHS.length - 1, Math.floor(p)); for (let k = 0; k < i; k++) sum += LENGTHS[k]; return sum + (p - i) * LENGTHS[i]; }

const read = () => { clock.y = lenis ? lenis.animatedScroll : scrollY; if (film) clock.p = place((clock.y - film.top) / film.height); };
function beat(now: number) {
  raf = requestAnimationFrame(beat);
  const dt = Math.min(0.1, Math.max(0.001, (now - last) / 1000)); last = now;
  lenis?.raf(now); read();
  for (const [, b] of beats) b(clock.p, dt, now);
}

export function start() {
  if (users++ === 0) {
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) lenis = new Lenis({ autoRaf: false, lerp: 0.085, wheelMultiplier: 0.95, smoothWheel: true, syncTouch: false, anchors: true, prevent: (n) => !!n.closest('[data-lenis-prevent]') });
    last = performance.now(); raf = requestAnimationFrame(beat);
  }
  return () => { if (--users === 0) { cancelAnimationFrame(raf); lenis?.destroy(); lenis = undefined; } };
}
export function onBeat(b: Beat, order = 1) { beats.push([order, b]); beats.sort((x, y) => x[0] - y[0]); return () => { const i = beats.findIndex(([, f]) => f === b); if (i >= 0) beats.splice(i, 1); }; }
export function stageAt(at: { top: number; height: number } | undefined) { film = at; read(); }
export function go(y: number, instant = false) { if (lenis) lenis.scrollTo(y, { immediate: instant, duration: instant ? undefined : 1.6, force: true }); else scrollTo({ top: y, behavior: 'instant' }); }
export const goTo = (p: number, instant = false) => { if (film) go(film.top + screens(p) * film.height, instant); };
export const hold = (on: boolean) => { if (on) lenis?.stop(); else lenis?.start(); };
