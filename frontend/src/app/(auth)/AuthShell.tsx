'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import CellFlow from '@/components/CellFlow/CellFlow';
import Logo from '@/components/Logo/Logo';
import { useOverview, useSession } from '@/lib/session';
import styles from './auth.module.css';

/** The split screen shared by sign-in and registration, with three figures from the database. */
export default function AuthShell({ title, desc, tagline, children }: { title: string; desc: string; tagline: string; children: React.ReactNode }) {
  const router = useRouter();
  const { me } = useSession();
  const { data } = useOverview();
  useEffect(() => { if (me) router.replace(`/dashboard/${me.role}`); }, [me, router]);
  const critical = data?.groups.filter((g) => g.level === 'critical').length;
  return (
    <div className={styles.splitLayout}>
      <aside className={styles.leftPanel}>
        <CellFlow className={styles.flow} />
        <div className={styles.leftContent}>
          <Link href="/" className={styles.logoMark}>
            <Logo size={44} />
          </Link>
          <p className={styles.tagline}>{tagline}</p>
          <dl className={styles.miniStats}>
            <div className={styles.statRow}><dt>Open requests</dt><dd className={styles.statHot}>{data?.totals.open_requests ?? '—'}</dd></div>
            <div className={styles.statRow}><dt>Critical blood groups</dt><dd>{critical ?? '—'}</dd></div>
            <div className={styles.statRow}><dt>Units in stock</dt><dd>{data?.groups.reduce((n, g) => n + g.units, 0) ?? '—'}</dd></div>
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
