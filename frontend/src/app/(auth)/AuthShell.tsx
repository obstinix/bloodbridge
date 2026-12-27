'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useOverview, useSession } from '@/lib/session';
import { time } from '@/lib/format';
import styles from './auth.module.css';

/** The split screen shared by sign-in and registration, with three figures from the database. */
export default function AuthShell({ title, desc, tagline, children }: { title: string; desc: string; tagline: string; children: React.ReactNode }) {
  const router = useRouter();
  const { me } = useSession();
  const { data, error, updatedAt } = useOverview();
  useEffect(() => { if (me) router.replace(`/dashboard/${me.role}`); }, [me, router]);
  const critical = data?.groups.filter((g) => g.level === 'critical').length;
  return (
    <div className={styles.splitLayout}>
      <aside className={styles.leftPanel}>
        <svg className={styles.lines} viewBox="0 0 400 700" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          <path className={styles.line} d="M -80 200 H 120 L 160 240 H 280 L 320 200 H 480" />
          <path className={styles.lineThin} d="M -60 350 H 100 L 140 380 H 300 L 340 350 H 480" />
          <path className={styles.line} style={{ animationDelay: '5s' }} d="M -60 540 H 90 L 130 505 H 270 L 310 540 H 480" />
        </svg>
        <div className={styles.leftContent}>
          <Link href="/" className={styles.logoMark}>
            <svg width="32" height="32" viewBox="0 0 24 24" fill="var(--crimson)" aria-hidden="true"><path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z" /></svg>
            <span>BloodBridge</span>
          </Link>
          <p className={styles.tagline}>{tagline}</p>
          <dl className={styles.miniStats}>
            <div className={styles.statRow}><dt>Open requests</dt><dd className={styles.statHot}>{data?.totals.open_requests ?? '—'}</dd></div>
            <div className={styles.statRow}><dt>Critical blood groups</dt><dd>{critical ?? '—'}</dd></div>
            <div className={styles.statRow}><dt>Blood bank server</dt><dd className={error ? styles.statHot : data ? styles.statGood : undefined}>{error ? 'Not answering' : data && updatedAt ? `Up at ${time(updatedAt)}` : 'Connecting'}</dd></div>
          </dl>
        </div>
      </aside>
      <main id="main" tabIndex={-1} className={styles.rightPanel}>
        <div className={styles.formContainer}>
          <div><h1 className={styles.formTitle}>{title}</h1><p className={styles.formDesc}>{desc}</p></div>
          {children}
        </div>
      </main>
    </div>
  );
}
