'use client';

import React, { useEffect, useRef, useState } from 'react';
import type { Group } from '@/lib/api';
import { onBeat, start } from '@/film/clock';
import type { Chamber } from '@/film/chamber';
import styles from './DonorCard.module.css';

const file = (g: Group) => `${process.env.NEXT_PUBLIC_BASE_PATH ?? ''}/film/cells-${g.replace('-', 'n').replace('+', 'p').toLowerCase()}.webp`;
/** The chamber in the card. A picture first, and living cells where the browser can draw them and motion is welcome. `lean` is read in every frame. */
export default function Window({ group, live, lean }: { group: Group; live: boolean; lean?: () => [number, number] }) {
  const canvas = useRef<HTMLCanvasElement>(null), it = useRef<Chamber | null>(null), tilt = useRef(lean); tilt.current = lean;
  const [on, setOn] = useState(false), [none, setGone] = useState(false), now = useRef(group); now.current = group;
  useEffect(() => {
    if (!live || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let gone = false, off = () => {}, seen = false; const c = canvas.current!;
    // In the film the card waits, unseen, behind the first chapter. It comes to life when it is shown
    let busy = false; const hidden = () => !!c.closest('[data-shown=no]'), ready = () => { if (seen && !hidden() && !it.current) void begin(); }, look = setInterval(ready, 400);
    const watch = new IntersectionObserver(([e]) => { seen = e.isIntersecting && e.intersectionRect.width > 0; ready(); }); watch.observe(c);
    const begin = async () => {
      if (busy) return; busy = true;
      const gl = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: true }); if (!gl) { setGone(true); return; } gl.getExtension('WEBGL_lose_context')?.loseContext();
      try {
        const { Chamber: Make } = await import('@/film/chamber'); if (gone) return; const x = new Make(c); it.current = x; x.size(c.clientWidth, c.clientHeight, Math.min(2, devicePixelRatio)); x.group(now.current, true);
        const stop = start(), quit = onBeat((_, dt) => { if (!seen || document.hidden || hidden()) return; const l = tilt.current?.(); if (l) x.lean(l[0], l[1]); x.frame(Math.min(dt, 0.05)); setOn(true); }, 2); off = () => { quit(); stop(); };
      } catch { setGone(true); /* the picture stays */ }
    };
    c.addEventListener('webglcontextlost', () => setOn(false));
    return () => { gone = true; clearInterval(look); watch.disconnect(); off(); it.current?.dispose(); it.current = null; };
  }, [live]);
  useEffect(() => { it.current?.group(group); }, [group]);
  return <div className={styles.window} data-live={on || undefined}><img src={file(group)} alt="" width={248} height={400} decoding="async" />{live && !none && <canvas ref={canvas} aria-hidden="true" />}</div>;
}
