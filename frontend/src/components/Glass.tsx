'use client';

import { useEffect } from 'react';

/** The light on every sheet of glass follows the pointer, and one filter lets Chromium bend what lies behind. */
export default function Glass() {
  useEffect(() => {
    if (!matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    let last: HTMLElement | null = null;
    const move = (e: PointerEvent) => { const g = (e.target as Element | null)?.closest?.<HTMLElement>('.glass') ?? null; if (last && last !== g) { last.style.removeProperty('--gx'); last.style.removeProperty('--gy'); } last = g; if (!g) return; const b = g.getBoundingClientRect(); g.style.setProperty('--gx', `${Math.round(e.clientX - b.left)}px`); g.style.setProperty('--gy', `${Math.round(e.clientY - b.top)}px`); };
    addEventListener('pointermove', move, { passive: true }); return () => removeEventListener('pointermove', move);
  }, []);
  return <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true"><filter id="bend" x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB"><feTurbulence type="fractalNoise" baseFrequency="0.008 0.012" numOctaves="1" seed="4" result="n" /><feGaussianBlur in="n" stdDeviation="3" result="s" /><feDisplacementMap in="SourceGraphic" in2="s" scale="46" xChannelSelector="R" yChannelSelector="G" /></filter></svg>;
}
