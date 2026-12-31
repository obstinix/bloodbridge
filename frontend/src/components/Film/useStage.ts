'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { clock, goTo, onBeat, SCREENS, stageAt, start } from '@/film/clock';
import { adjust, capable, settings } from '@/film/chip';
import type { Film } from '@/film/film';

const useLayout = typeof window === 'undefined' ? useEffect : useLayoutEffect;
/** `still` is the page with pictures, for everyone the film can not or should not run for. `film` holds the stage still and scrolls through the story. */
export type Mode = 'still' | 'film';

/** Decides between the film and its pictures. `?scene=still` and `?scene=live` choose by hand, and `?scene=stage` runs the clock and the words over the picture alone. */
export function useMode() {
  const [mode, setMode] = useState<Mode>('still');
  useLayout(() => {
    const asked = new URLSearchParams(location.search).get('scene'), calm = matchMedia('(prefers-reduced-motion: reduce)'), saver = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
    // In a very low window, such as a phone on its side or a page zoomed to 200%, a stage that holds still would not fit
    const choose = () => setMode(!calm.matches && asked !== 'still' && innerHeight >= 540 && !(saver && asked !== 'live') && 'WebGL2RenderingContext' in window ? 'film' : 'still');
    choose(); calm.addEventListener('change', choose); return () => calm.removeEventListener('change', choose);
  }, []);
  return [mode, setMode] as const;
}

const ease = (t: number) => t * t * (3 - 2 * t);
/** Shows every phrase that has a place in the story: `data-in` and `data-out`, in chapters. It is moved by the same number, in the same frame, as the camera. */
function words(root: HTMLElement) {
  const all = [...root.querySelectorAll<HTMLElement>('[data-in]')].map((el) => ({ el, from: Number(el.dataset.in), to: Number(el.dataset.out ?? 99), last: -1 }));
  return (p: number) => {
    for (const w of all) {
      const a = Math.min(1, Math.max(0, (p - w.from) / 0.07)), b = Math.min(1, Math.max(0, (w.to - p) / 0.06)), k = w.from <= 0 ? ease(b) : ease(Math.min(a, b));
      if (k === w.last) continue; w.last = k;
      w.el.style.opacity = k.toFixed(3); w.el.style.transform = k === 1 ? '' : `translate3d(0,${((1 - k) * (p < (w.from + w.to) / 2 ? 22 : 0)).toFixed(1)}px,0)`; w.el.style.pointerEvents = k > 0.6 ? '' : 'none'; w.el.dataset.shown = k > 0.02 ? 'yes' : 'no';
    }
    root.dataset.p = p.toFixed(4);
  };
}

/** Runs the film in a canvas, on the page's one clock. The picture of the first chapter stays until the first frame is ready. */
export function useStage(mode: Mode, fail: () => void, each: (p: number, film: Film | null) => void) {
  const track = useRef<HTMLDivElement>(null), stage = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), film = useRef<Film | null>(null), told = useRef(each); told.current = each;
  const [live, setLive] = useState(false), [warm, setWarm] = useState(false);
  const measure = useCallback(() => { const b = track.current?.getBoundingClientRect(); if (b) stageAt({ top: b.top + scrollY, height: stage.current!.offsetHeight }); }, []);

  useLayout(() => {
    if (mode !== 'film') { setLive(false); return; }
    const off = start(); measure(); const show = words(stage.current!); show(clock.p); const size = new ResizeObserver(measure); size.observe(stage.current!); size.observe(document.body);
    const stop = onBeat((p) => { show(p); told.current(p, film.current); }, 1);
    // A key or a screen reader can reach words that are not in the picture. Then the story goes to them
    const reach = (e: FocusEvent) => { const el = (e.target as HTMLElement).closest<HTMLElement>('[data-in]'); if (el?.dataset.shown === 'no') goTo(Math.max(0, (Number(el.dataset.in) + Math.min(7, Number(el.dataset.out ?? 7))) / 2), true); };
    stage.current!.addEventListener('focusin', reach); const box = stage.current!;
    return () => { box.removeEventListener('focusin', reach); size.disconnect(); stop(); off(); stageAt(undefined); box.querySelectorAll<HTMLElement>('[data-in]').forEach((el) => { el.style.opacity = el.style.transform = el.style.pointerEvents = ''; delete el.dataset.shown; }); };
  }, [mode, measure]);

  useEffect(() => {
    if (mode !== 'film' || location.search.includes('scene=stage')) return;
    let gone = false, made: Film | null = null, stop = () => {}, wait = 0, idle = 0;
    const go = async () => {
      quiet(); if (gone) return;
      // Asking costs time on a slow machine, so it is asked only now that the film is wanted
      const asked = location.search.includes('scene=live'); if (!capable(asked)) { fail(); return; }
      try {
        const { Film: Make } = await import('@/film/film'); if (gone || !canvas.current) return;
        const { scale, ratio: first, most } = settings(); made = new Make(canvas.current, scale); film.current = made;
        let ratio = first, sum = 0, n = 0, calm = 0, w = 0, h = 0;
        const fit = () => { const b = stage.current!; w = b.clientWidth; h = b.clientHeight; made!.size(w, h, ratio); }; fit();
        const change = new ResizeObserver(() => { if (stage.current && (stage.current.clientWidth !== w || stage.current.clientHeight !== h)) fit(); }); change.observe(stage.current!);
        const ready = made.prepare();
        // Words, card and room are drawn once behind the first picture. A browser prepares its own effects at the first drawing, and would stop the film for that later on
        setWarm(true); await ready; await new Promise((r) => { let n = 0; const f = () => { if (++n > 6) r(0); else requestAnimationFrame(f); }; f(); setTimeout(r, 1200); }); setWarm(false); if (gone) { change.disconnect(); return; }
        let shown = false;
        const off = onBeat((p, dt) => {
          if (p >= 6.32 || !stage.current || document.hidden) return; // the room is open, and it is a picture
          const b = track.current!.getBoundingClientRect(); if (b.bottom < 0) return;
          made!.frame(p, dt); canvas.current!.dataset.p = made!.p.toFixed(4); if (!shown) { shown = true; setLive(true); }
          // Slow for a while: fewer points first, then fewer cells. Fast for long: a little more again
          sum += dt; if (++n < (calm ? 45 : 24)) return; const ms = (sum / n) * 1000; sum = n = 0; calm++;
          if (ms > 70 && ratio <= 0.55 && p < 0.4 && !asked) { fail(); return; } // too slow even so, and nobody has gone far yet
          const next = adjust(ms, ratio, most, calm); if (Math.abs(next - ratio) > 0.02) { ratio = next; fit(); calm = 0; } else if (ms > 21 && made!.tier > 0.45) { made!.tier -= 0.15; calm = 0; }
        }, 0);
        const lost = (e: Event) => { e.preventDefault(); fail(); }; canvas.current.addEventListener('webglcontextlost', lost); const c = canvas.current;
        stop = () => { off(); change.disconnect(); c.removeEventListener('webglcontextlost', lost); };
      } catch (e) { console.warn('The film could not start, so its pictures are shown.', e); if (!gone) fail(); }
    };
    // The words and the picture come first. The film is asked for when the page has settled, or as soon as someone moves
    const events = ['pointermove', 'touchstart', 'wheel', 'keydown', 'scroll'] as const, soon = () => { wait = window.setTimeout(() => { idle = (window.requestIdleCallback ?? ((f: () => void) => setTimeout(f, 1)))(() => void go(), { timeout: 1500 }) as number; }, 500); };
    const quiet = () => { clearTimeout(wait); window.cancelIdleCallback?.(idle); events.forEach((e) => removeEventListener(e, now)); removeEventListener('load', soon); }; const now = () => void go();
    events.forEach((e) => addEventListener(e, now, { passive: true, once: true })); if (matchMedia('(pointer: coarse)').matches && !location.search.includes('scene=live')) { /* a phone waits for the first touch */ } else if (document.readyState === 'complete') soon(); else addEventListener('load', soon, { once: true });
    return () => { gone = true; setWarm(false); quiet(); stop(); made?.dispose(); film.current = null; };
  }, [mode, fail]);

  return { track, stage, canvas, film, live, warm, height: `calc(${SCREENS + 1} * 100svh)` };
}
