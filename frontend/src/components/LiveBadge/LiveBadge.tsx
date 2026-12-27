'use client';

import React from 'react';
import { useOverview } from '@/lib/session';
import { time } from '@/lib/format';
import styles from './LiveBadge.module.css';

/** "Live" only while refreshes are succeeding, with the time of the last one. */
export default function LiveBadge({ className = '', source }: { connected?: boolean; className?: string; source?: { updatedAt?: Date; error?: unknown } }) {
  const overview = useOverview();
  const { updatedAt, error } = source ?? overview;
  const live = !!updatedAt && !error;
  return (
    <div className={`${styles.badge} ${live ? styles.connected : styles.disconnected} ${className}`} title={updatedAt ? `Last updated at ${time(updatedAt)}` : undefined}>
      <span className={`${styles.dot} ${live ? styles.dotConnected : styles.dotDisconnected}`} />
      <span>{live ? 'Live' : error ? 'Offline' : 'Connecting'}</span>
      {updatedAt && <time className={styles.time}>{time(updatedAt)}</time>}
    </div>
  );
}
