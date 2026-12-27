'use client';

import React, { useLayoutEffect, useRef } from 'react';
import Link from 'next/link';
import type { StockGroup } from '@/lib/api';
import { nice, plural, spoken } from '@/lib/format';
import styles from './EmergencyBanner.module.css';

export default function EmergencyBanner({ stock, seconds, onDismiss, respond }: { stock: StockGroup; seconds: number; onDismiss: () => void; respond: string }) {
  const ref = useRef<HTMLDivElement>(null);
  // The page moves down by the banner's own height, so it never covers anything.
  useLayoutEffect(() => {
    const root = document.documentElement;
    const size = new ResizeObserver(() => root.style.setProperty('--banner-height', `${ref.current?.offsetHeight ?? 0}px`));
    size.observe(ref.current!);
    return () => { size.disconnect(); root.style.setProperty('--banner-height', '0px'); };
  }, []);
  return (
    <div ref={ref} className={styles.banner} role="region" aria-label="Blood shortage" style={{ '--dismiss-duration': `${seconds}s` } as React.CSSProperties}>
      <div className={styles.left}>
        <svg className={styles.icon} width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3 2 20h20L12 3Z" /><path d="M12 10v4M12 17h.01" /></svg>
        <span>CRITICAL: <strong aria-hidden="true">{nice(stock.blood_group)}</strong><span className="sr">{spoken(stock.blood_group)}</span> stock at <strong>{plural(stock.units, 'unit')}</strong></span>
        <span className={styles.separator} aria-hidden="true">—</span>
        <Link href={respond} className={styles.ctaLink}>Respond Now →</Link>
      </div>
      <button onClick={onDismiss} className={styles.dismissBtn} aria-label="Dismiss alert">✕</button>
      {/* Drains over eight seconds, pauses while someone is on the banner, then closes it. */}
      <div className={styles.progressTrack}><div className={styles.progressBar} onAnimationEnd={onDismiss} /></div>
    </div>
  );
}
