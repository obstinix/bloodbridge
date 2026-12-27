'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Button from '@/components/Button/Button';
import { api } from '@/lib/api';
import styles from './offline.module.css';

/** The service worker shows this when a page cannot be loaded. It keeps checking and goes back by itself. */
export default function OfflinePage() {
  const [state, setState] = useState<'checking' | 'offline' | 'server'>('checking');
  const check = useCallback(async () => {
    setState('checking');
    if (!navigator.onLine) return setState('offline');
    try {
      await api('GET', '/health');
      const here = location.pathname.replace(/\/$/, '').endsWith('/offline');
      if (here) location.replace(`${process.env.NEXT_PUBLIC_BASE_PATH}/`); else location.reload();
    } catch { setState('server'); }
  }, []);
  useEffect(() => {
    void check();
    const timer = setInterval(() => void check(), 10_000);
    const online = () => void check();
    window.addEventListener('online', online);
    return () => { clearInterval(timer); window.removeEventListener('online', online); };
  }, [check]);
  return (
    <main id="main" tabIndex={-1} className={styles.container}>
      <div className={styles.card}>
        <div className={styles.icon}><svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="var(--crimson-text)" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true"><path d="M1 1l22 22M16.72 11.06A10.94 10.94 0 0 1 19 12.55M5 12.55a10.94 10.94 0 0 1 5.17-2.39M10.71 5.05A16 16 0 0 1 22.56 9M1.42 9a15.91 15.91 0 0 1 4.7-2.88M8.53 16.11a6 6 0 0 1 6.95 0M12 20h.01" /></svg></div>
        <h1 className={styles.title}>{state === 'server' ? 'Server Not Answering' : 'No Connection'}</h1>
        <p className={styles.body}>{state === 'server' ? 'You are online, but the blood bank’s server is not answering yet. It may be waking up.' : 'BloodBridge shows current stock and requests, so it needs a connection. Nothing old is shown in its place.'}</p>
        <div className={styles.statusRow} role="status"><span className={styles.statusDot} /><span className={styles.statusText}>{state === 'checking' ? 'Checking now' : 'Checking again every 10 seconds'}</span></div>
        <Button onClick={() => void check()} disabled={state === 'checking'}>Check Now</Button>
        <p className={styles.note}>In an emergency, call <a href="tel:112" style={{ textDecoration: 'underline' }}>112</a>.</p>
      </div>
    </main>
  );
}
