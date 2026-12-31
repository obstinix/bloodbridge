'use client';

import React, { useLayoutEffect, useRef } from 'react';
import Link from 'next/link';
import { X } from 'lucide-react';
import type { StockGroup } from '@/lib/api';
import { nice, plural, spoken } from '@/lib/format';
import IconButton from '../IconButton/IconButton';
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
      <IconButton label="Dismiss alert" className={styles.dismiss} onClick={onDismiss}><X size={18} aria-hidden="true" /></IconButton>
      {/* Drains over eight seconds, pauses while someone is on the banner, then closes it. */}
      <div className={styles.progressTrack}><div className={styles.progressBar} onAnimationEnd={onDismiss} /></div>
    </div>
  );
}
