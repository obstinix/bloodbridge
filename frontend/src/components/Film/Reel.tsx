'use client';

import React, { useEffect, useRef, useState } from 'react';
import { onBeat, start } from '@/film/clock';
import { adjust, settings } from '@/film/chip';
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
        const { Film: Make } = await import('@/film/film'); if (gone || !canvas.current) return; const { scale, ratio: first, most } = settings(), x = film = new Make(canvas.current, { ...scale, open: 0.02, row: light ? scale.row * 0.5 : scale.row, inside: scale.inside * (light ? 0.8 : 1) }); x.own = shots;
        let ratio = first, calm = 0; const fit = () => { const b = box.current; if (b && b.clientWidth) x.size(b.clientWidth, b.clientHeight, ratio); }; fit(); const size = new ResizeObserver(fit); size.observe(box.current!); const watch = new IntersectionObserver(([e]) => { seen = e.isIntersecting; }); watch.observe(box.current!); if (p >= 2) await x.prepare(); if (gone) return;
        let shown = false, sum = 0, n = 0; const stop = start(), quit = onBeat((_, dt) => { if (!seen || document.hidden) return; x.frame(p, dt * speed); told.current?.(x); if (!shown) { shown = true; setOn(true); said.current?.(); } sum += dt; if (++n >= 45) { const next = adjust((sum / n) * 1000, ratio, most, ++calm); if (Math.abs(next - ratio) > 0.02) { ratio = next; calm = 0; fit(); } sum = n = 0; } }, 0);
        off = () => { quit(); stop(); size.disconnect(); watch.disconnect(); };
      } catch { /* the picture stays */ }
    };
    // A phone keeps the picture until someone touches the page, as on the landing page
    const touch = () => { removeEventListener('pointerdown', touch); removeEventListener('scroll', touch); void begin(); };
    if (matchMedia('(pointer: coarse)').matches) { addEventListener('pointerdown', touch, { passive: true }); addEventListener('scroll', touch, { passive: true }); } else wait = window.setTimeout(() => void begin(), 350); const c = canvas.current, lost = (e: Event) => { e.preventDefault(); setOn(false); off(); }; c?.addEventListener('webglcontextlost', lost);
    return () => { gone = true; clearTimeout(wait); removeEventListener('pointerdown', touch); removeEventListener('scroll', touch); off(); film?.dispose(); c?.removeEventListener('webglcontextlost', lost); };
  }, [can, p, speed, light, shots]);
  const base = process.env.NEXT_PUBLIC_BASE_PATH ?? '';
  return <div ref={box} className={`${styles.reel} ${className}`} data-live={on || undefined} aria-hidden="true"><picture><source srcSet={`${base}/film/${still}.avif`} type="image/avif" /><img src={`${base}/film/${still}.webp`} alt="" decoding="async" /></picture>{can && <canvas ref={canvas} />}</div>;
}
