'use client';

import React, { useEffect, useRef, useState } from 'react';
import { onBeat, start } from '@/film/clock';
import type { Film } from '@/film/film';
import type { Shot } from '@/film/shots';
import styles from './Reel.module.css';

/**
 * One moment of the film, running by itself: chapter 1 slowed behind the sign-in, or the eight vessels on the inventory.
 * The picture is there first, and stays where the film can not run. `each` is called in every frame, after it is drawn.
 */
export default function Reel({ p, speed = 1, still, className = '', each, light = false, onLive, shots }: { p: number; speed?: number; still: string; className?: string; each?: (film: Film) => void; light?: boolean; onLive?: () => void; shots?: Shot[] }) {
  const box = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), told = useRef(each), said = useRef(onLive), [on, setOn] = useState(false), [can, setCan] = useState(false); told.current = each; said.current = onLive;
  useEffect(() => { setCan(!matchMedia('(prefers-reduced-motion: reduce)').matches && !(navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData); }, []);
  useEffect(() => {
    if (!can) return; let gone = false, film: Film | undefined, off = () => {}, seen = true, wait = 0;
    const begin = async () => {
      try {
        const gl = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: true }), ok = !!gl?.getExtension('EXT_color_buffer_float'); gl?.getExtension('WEBGL_lose_context')?.loseContext(); if (!ok) return;
        const { Film: Make } = await import('@/film/film'); if (gone || !canvas.current) return; const phone = innerWidth < 768, x = film = new Make(canvas.current, light || phone ? { row: 0.5, open: 0.02, inside: 0.7, msaa: phone ? 2 : 4 } : { row: 1, open: 0.02, inside: 1, msaa: 4 }); x.own = shots;
        let ratio = Math.min(devicePixelRatio, phone ? 1.5 : 1.35); const fit = () => { const b = box.current; if (b && b.clientWidth) x.size(b.clientWidth, b.clientHeight, ratio); }; fit(); const size = new ResizeObserver(fit); size.observe(box.current!); const watch = new IntersectionObserver(([e]) => { seen = e.isIntersecting; }); watch.observe(box.current!); if (p >= 2) await x.prepare(); if (gone) return;
        let shown = false, sum = 0, n = 0; const stop = start(), quit = onBeat((_, dt) => { if (!seen || document.hidden) return; x.frame(p, dt * speed); told.current?.(x); if (!shown) { shown = true; setOn(true); said.current?.(); } sum += dt; if (++n >= 60) { if (sum / n > 0.0205 && ratio > 0.6) { ratio *= 0.82; fit(); } sum = n = 0; } }, 0);
        off = () => { quit(); stop(); size.disconnect(); watch.disconnect(); };
      } catch { /* the picture stays */ }
    };
    wait = window.setTimeout(() => void begin(), 350); const c = canvas.current, lost = (e: Event) => { e.preventDefault(); setOn(false); off(); }; c?.addEventListener('webglcontextlost', lost);
    return () => { gone = true; clearTimeout(wait); off(); film?.dispose(); c?.removeEventListener('webglcontextlost', lost); };
  }, [can, p, speed, light, shots]);
  const base = process.env.NEXT_PUBLIC_BASE_PATH ?? '';
  return <div ref={box} className={`${styles.reel} ${className}`} data-live={on || undefined} aria-hidden="true"><picture><source srcSet={`${base}/film/${still}.avif`} type="image/avif" /><img src={`${base}/film/${still}.webp`} alt="" decoding="async" /></picture>{can && <canvas ref={canvas} />}</div>;
}
