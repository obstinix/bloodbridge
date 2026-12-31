'use client';

import React, { useCallback, useEffect, useRef } from 'react';
import { hold } from '@/film/clock';
import styles from './Sheet.module.css';

/**
 * A glass sheet that comes up from the bottom of a phone. It follows the finger, and a flick or a long pull sends it away.
 * It stays in the page while closed, but can not be seen or reached.
 */
export default function Sheet({ id, label, open, onClose, children }: { id: string; label: string; open: boolean; onClose: () => void; children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null), grip = useRef<{ id: number; y: number; at: number; time: number; speed: number } | null>(null), close = useRef(onClose); close.current = onClose;
  useEffect(() => {
    if (!open) return;
    const before = document.activeElement as HTMLElement | null; hold(true); document.body.style.overflow = 'hidden';
    box.current!.querySelector<HTMLElement>('a, button, input')?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { close.current(); return; }
      if (e.key !== 'Tab') return; const all = [...box.current!.querySelectorAll<HTMLElement>('a, button, input')].filter((x) => x.offsetParent), first = all[0], last = all[all.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', key);
    return () => { document.removeEventListener('keydown', key); hold(false); document.body.style.overflow = ''; before?.focus?.({ preventScroll: true }); };
  }, [open]);
  const pull = useCallback((y: number, moving: boolean) => { const b = box.current!; b.style.transition = moving ? 'none' : ''; b.style.transform = y ? `translateY(${y < 0 ? y * 0.18 : y}px)` : ''; }, []);
  return (
    <>
      <div className={styles.scrim} data-open={open || undefined} onClick={onClose} />
      <div ref={box} id={id} role="dialog" aria-modal="true" aria-label={label} className={`glass ${styles.sheet}`} data-open={open || undefined} inert={!open} data-lenis-prevent>
        <div className={styles.grip} onPointerDown={(e) => { grip.current = { id: e.pointerId, y: e.clientY, at: e.clientY, time: e.timeStamp, speed: 0 }; e.currentTarget.setPointerCapture(e.pointerId); }}
          onPointerMove={(e) => { const g = grip.current; if (g?.id !== e.pointerId) return; g.speed = (e.clientY - g.at) / Math.max(1, e.timeStamp - g.time); g.at = e.clientY; g.time = e.timeStamp; pull(e.clientY - g.y, true); }}
          onPointerUp={(e) => { const g = grip.current; grip.current = null; pull(0, false); if (g && (e.clientY - g.y > 120 || (g.speed > 0.5 && e.timeStamp - g.time < 60))) onClose(); /* held still first, it is not a flick */ }} onPointerCancel={() => { grip.current = null; pull(0, false); }}><i aria-hidden="true" /></div>
        <div className={styles.body}>{children}</div>
      </div>
    </>
  );
}
