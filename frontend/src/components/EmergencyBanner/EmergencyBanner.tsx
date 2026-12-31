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
    <div ref={ref} className={styles.banner} role="region" data-banner aria-label="Blood shortage" style={{ '--dismiss-duration': `${seconds}s` } as React.CSSProperties}>
      <div className={styles.left}>
        <span><strong aria-hidden="true">{nice(stock.blood_group)}</strong><span className="sr">{spoken(stock.blood_group)}</span> is critically low, with {plural(stock.units, 'unit')} left.</span>
        <Link href={respond} className={styles.ctaLink}>See who needs help</Link>
      </div>
      <button onClick={onDismiss} className={styles.dismissBtn} aria-label="Dismiss alert"><svg width="16" height="16" viewBox="0 0 16 16" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true"><path d="m3 3 10 10M13 3 3 13" /></svg></button>
      {/* Drains over eight seconds, pauses while someone is on the banner, then closes it. */}
      <div className={styles.progressTrack}><div className={styles.progressBar} onAnimationEnd={onDismiss} /></div>
    </div>
  );
}
