'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { X } from 'lucide-react';
import type { StockGroup } from '@/lib/api';
import { nice, plural, spoken } from '@/lib/format';
import IconButton from '../IconButton/IconButton';
import styles from './EmergencyBanner.module.css';

/** A small glass notice that grows out of a dot beside the navigation. After a while it folds back into a dot with the group beside it, and moves nothing on the page. */
export default function EmergencyBanner({ stock, seconds, folded, onDismiss, onOpen, respond }: { stock: StockGroup; seconds: number; folded: boolean; onDismiss: () => void; onOpen: () => void; respond: string }) {
  const [still, setStill] = useState(false), held = useRef(false), done = useRef(onDismiss); done.current = onDismiss;
  // It waits while someone is on it. Afterwards the dot keeps it in reach, so nobody can miss it for being slow
  useEffect(() => { if (folded || still) return; let left = seconds * 10; const t = setInterval(() => { if (!held.current && !document.hidden && --left <= 0) done.current(); }, 100); return () => clearInterval(t); }, [folded, still, seconds]);
  const name = <><strong aria-hidden="true">{nice(stock.blood_group)}</strong><span className="sr">{spoken(stock.blood_group)}</span></>;
  if (folded) return <button type="button" className={`glass ${styles.dot}`} data-banner-dot onClick={() => { setStill(true); onOpen(); }}><i aria-hidden="true" /><span>{nice(stock.blood_group)} low</span><span className="sr">. Show the shortage</span></button>;
  return (
    <div className={`glass ${styles.notice}`} data-bend role="region" data-banner aria-label="Blood shortage" onPointerEnter={() => { held.current = true; }} onPointerLeave={() => { held.current = false; }} onFocus={() => { held.current = true; }} onBlur={() => { held.current = false; }}>
      <i aria-hidden="true" />
      <p>{name} is critically low, with {plural(stock.units, 'unit')} left. <Link href={respond}>See who needs help</Link></p>
      <IconButton label="Dismiss alert" className={styles.close} onClick={onDismiss} autoFocus={still}><X size={18} aria-hidden="true" /></IconButton>
    </div>
  );
}
