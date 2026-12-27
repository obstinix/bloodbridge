'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import TopNav from '@/components/TopNav/TopNav';
import Footer from '@/components/Footer/Footer';
import BloodInventoryGrid from '@/components/BloodInventoryGrid/BloodInventoryGrid';
import LiveBadge from '@/components/LiveBadge/LiveBadge';
import ServerNotice from '@/components/Notice/Notice';
import { useApi, type Centres } from '@/lib/api';
import { ago, nice, plural } from '@/lib/format';
import { useOverview } from '@/lib/session';
import styles from './inventory.module.css';

const FAMILIES = ['all', 'O', 'A', 'B', 'AB'] as const;

export default function InventoryPage() {
  const { data, error, reload } = useOverview();
  const places = useApi<Centres>('/public/centres');
  const [family, setFamily] = useState<(typeof FAMILIES)[number]>('all');
  const groups = data?.groups;
  const shown = groups?.filter((g) => family === 'all' || g.blood_group.slice(0, -1) === family);
  const units = groups?.reduce((n, g) => n + g.units, 0) ?? 0;
  const target = groups?.reduce((n, g) => n + g.target, 0) ?? 0;
  const short = groups?.filter((g) => g.level === 'critical' || g.level === 'low').sort((a, b) => a.units / a.target - b.units / b.target);

  return (
    <div className={styles.container}>
      <TopNav />
      <main id="main" tabIndex={-1} className={styles.content}>
        <div className={styles.header}>
          <div className={styles.headerLeft}><h1 className={styles.title}>Blood Bank Inventory</h1><LiveBadge /></div>
          <span className={styles.timestamp}>{data ? `${plural(units, 'unit')} of red cells in stock` : 'Counting the units in stock'}</span>
        </div>
        <ServerNotice error={error} waiting={!data} stale={!!data} retry={() => void reload()} />
        <div className={styles.filterRow}>
          <div className={styles.chips} role="group" aria-label="Show">
            {FAMILIES.map((f) => <button key={f} aria-pressed={family === f} onClick={() => setFamily(f)} className={`${styles.chip} ${family === f ? styles.chipActive : ''}`}>{f === 'all' ? 'All Types' : `Type ${f}`}</button>)}
          </div>
        </div>
        <div className={styles.layout}>
          <div className={styles.mainGrid}>
            <BloodInventoryGrid inventory={shown?.map((g) => ({ bloodType: g.blood_group, units: g.units, maxCapacity: g.target, lastUpdated: g.changed_at ? ago(g.changed_at) : 'no movement yet' }))} />
            <p className={styles.explain}>Each bar compares the units in stock with the level the blood bank aims for. At 20% or less a group is critical, and at 40% or less it is low. The time shows when units last came in or went out.</p>
          </div>
          <aside className={styles.sidebar} aria-label="Summary">
            <section className={styles.panel}>
              <h2 className={styles.panelTitle}>Summary</h2>
              <ul className={styles.summaryList}>
                <li className={styles.summaryItem}><span>In stock</span><span>{groups ? plural(units, 'unit') : '—'}</span></li>
                <li className={styles.summaryItem}><span>Of the target</span><span>{groups ? `${Math.round((100 * units) / target)}%` : '—'}</span></li>
                <li className={styles.summaryItem}><span>Asked for</span><span>{groups ? plural(groups.reduce((n, g) => n + g.requested, 0), 'unit') : '—'}</span></li>
              </ul>
            </section>
            <section className={styles.panel}>
              <h2 className={styles.panelTitle}>Shortages</h2>
              {!short && !error && [0, 1, 2, 3].map((i) => <div key={i} className={styles.shortSkeleton} />)}
              {short?.map((g) => (
                <div key={g.blood_group} className={styles.alertCard} style={g.level === 'low' ? { borderLeftColor: 'var(--status-low)' } : undefined}>
                  <div className={styles.alertTitle} style={g.level === 'low' ? { color: 'var(--status-low)' } : undefined}>{nice(g.blood_group)} is {g.level}</div>
                  <p className={styles.alertDesc}>{plural(g.units, 'unit')} in stock, target {g.target}{g.requested ? `, ${g.requested} asked for` : ''}.</p>
                </div>
              ))}
              {short?.length === 0 && <p className={styles.explain}>Every group is above 40% of its target.</p>}
            </section>
            <section className={styles.panel}>
              <h2 className={styles.panelTitle}>Where to Give</h2>
              <ul className={styles.places}>{!places.data && !places.error && [0, 1, 2, 3].map((i) => <li key={i} aria-hidden="true"><strong>&nbsp;</strong><span>&nbsp;</span></li>)}{places.data?.centres.map((c) => <li key={c.id}><strong>{c.name}</strong><span>{c.city}</span></li>)}</ul>
              {places.data?.centres.length === 0 && <p className={styles.explain}>No donation centre is listed yet.</p>}
              <Link href="/dashboard/donor/schedule" className={styles.more}>Book a visit →</Link>
            </section>
          </aside>
        </div>
      </main>
      <Footer />
    </div>
  );
}
