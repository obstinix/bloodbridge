'use client';

import React, { useState } from 'react';
import Footer from '@/components/Footer/Footer';
import AskedHeld from '@/components/graphs/AskedHeld';
import BloodBags from '@/components/graphs/BloodBags';
import Ribbons from '@/components/graphs/Ribbons';
import Button from '@/components/Button/Button';
import { Choices } from '@/components/Chip/Chip';
import ServerNotice from '@/components/Notice/Notice';
import { useApi, type Centres } from '@/lib/api';
import { nice, plural, time } from '@/lib/format';
import { useOverview } from '@/lib/session';
import styles from './inventory.module.css';

export default function InventoryPage() {
  const { data, error, updatedAt, reload } = useOverview();
  const places = useApi<Centres>('/public/centres');
  const [family, setFamily] = useState<'all' | 'O' | 'A' | 'B' | 'AB'>('all');
  const groups = data?.groups;
  const shown = groups?.filter((g) => family === 'all' || g.blood_group.slice(0, -1) === family);
  const units = groups?.reduce((n, g) => n + g.units, 0) ?? 0;
  const target = groups?.reduce((n, g) => n + g.target, 0) ?? 0;
  const short = groups?.filter((g) => g.level === 'critical' || g.level === 'low').sort((a, b) => a.units / a.target - b.units / b.target);

  return (
    <div className={styles.container}>
      <main id="main" tabIndex={-1} className={styles.content}>
        <div className={styles.header}>
          <h1 className={styles.title}>Blood bank inventory</h1>
          <span className={styles.timestamp}>{data ? `${plural(units, 'unit')} of red cells in stock${updatedAt ? `, checked at ${time(updatedAt)}` : ''}` : 'Counting the units in stock'}</span>
        </div>
        <ServerNotice error={error} waiting={!data} stale={!!data} retry={() => void reload()} />
        <div className={styles.filterRow}>
          <Choices label="Show" options={[['all', 'All types'], ['O', 'Type O'], ['A', 'Type A'], ['B', 'Type B'], ['AB', 'Type AB']]} value={family} onChange={setFamily} />
        </div>
        <div className={styles.layout}>
          <div className={styles.mainGrid}>
            <BloodBags groups={shown} />
            <section aria-labelledby="asked"><h2 id="asked" className={styles.graphTitle}>Asked for, and held</h2>{groups && <AskedHeld groups={shown ?? groups} />}</section>
            <section aria-labelledby="whom"><h2 id="whom" className={styles.graphTitle}>Who it could help</h2>{groups && <Ribbons groups={groups} />}</section>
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
              <h2 className={styles.panelTitle}>Where to give</h2>
              <ul className={styles.places}>{!places.data && !places.error && [0, 1, 2, 3].map((i) => <li key={i} aria-hidden="true"><strong>&nbsp;</strong><span>&nbsp;</span></li>)}{places.data?.centres.map((c) => <li key={c.id}><strong>{c.name}</strong><span>{c.city}</span></li>)}</ul>
              {places.data?.centres.length === 0 && <p className={styles.explain}>No donation centre is listed yet.</p>}
              <Button variant="link" arrow href="/dashboard/donor/schedule">Book a visit</Button>
            </section>
          </aside>
        </div>
      </main>
      <Footer />
    </div>
  );
}
