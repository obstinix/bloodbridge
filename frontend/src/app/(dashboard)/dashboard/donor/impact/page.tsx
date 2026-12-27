'use client';

import React, { useEffect, useState } from 'react';
import BadgeGrid from '@/components/profile/BadgeGrid';
import DonationHeatmap from '@/components/profile/DonationHeatmap';
import Button from '@/components/Button/Button';
import Count from '@/components/Count/Count';
import ServerNotice from '@/components/Notice/Notice';
import { useApi, type Donation } from '@/lib/api';
import { badges } from '@/lib/badges';
import { day, daysFrom, isoDay, plural } from '@/lib/format';
import { useSession } from '@/lib/session';
import styles from './impact.module.css';

const RADIUS = 90, AROUND = 2 * Math.PI * RADIUS;

export default function DonorImpactPage() {
  const me = useSession().me!;
  const { data, error, reload } = useApi<Donation[]>('/donations');
  const given = data?.filter((d) => d.status === 'completed') ?? [];
  const all = badges(me, data ?? []);
  const goal = [1, 5, 10, 25, 50, 100].find((n) => n > given.length) ?? given.length;
  const next = all.find((b) => b.have < b.need && b.need > 1) ?? all.find((b) => b.have < b.need);
  const thisYear = given.filter((d) => d.date.slice(0, 4) === isoDay().slice(0, 4)).length;
  const [drawn, setDrawn] = useState(false);
  useEffect(() => { if (data) { const f = requestAnimationFrame(() => setDrawn(true)); return () => cancelAnimationFrame(f); } }, [data]);
  const since = me.last_donation ? daysFrom(me.last_donation) : undefined;

  return (
    <div className={styles.container}>
      <div className={styles.header}><h1 className={styles.title}>Your Impact Journey</h1><p className={styles.subtitle}>Counted from donations the blood bank recorded. Nothing here is estimated.</p></div>
      <ServerNotice error={error} waiting={!data} stale={!!data} retry={() => void reload()} />
      <div className={styles.ringSection}>
        <div className={styles.ringWrapper}>
          <svg className={styles.ringSvg} width="220" height="220" viewBox="0 0 220 220" role="img" aria-label={`${given.length} of ${goal} donations`}>
            <circle className={styles.ringTrack} cx="110" cy="110" r={RADIUS} fill="none" strokeWidth="12" />
            {given.length > 0 && <circle className={styles.ringProgress} cx="110" cy="110" r={RADIUS} fill="none" strokeWidth="12" strokeLinecap="round" strokeDasharray={AROUND} strokeDashoffset={drawn ? AROUND * (1 - given.length / goal) : AROUND} transform="rotate(-90 110 110)" />}
          </svg>
          <div className={styles.ringCenter}><span className={styles.ringValue}><Count value={data && given.length} duration={1200} /></span><span className={styles.ringLabel}>of {goal} donations</span></div>
        </div>
        <dl className={styles.breakdownRow}>
          {([['Donations', data && given.length], ['This Year', data && thisYear], ['People Helped, at Most', data && given.length * 3], ['Days Since the Last', data && since]] as const).map(([label, value]) => (
            <div key={label} className={styles.breakdownItem}><dd className={styles.breakdownValue}>{label.startsWith('Days') && data && since === undefined ? 'None yet' : <Count value={value} duration={1200} />}</dd><dt className={styles.breakdownLabel}>{label}</dt></div>
          ))}
        </dl>
        <p className={styles.fine}>Each donation can help up to three people. Nobody can say exactly how many it did.</p>
      </div>
      <div className={styles.layout}>
        <section className={styles.panel} aria-labelledby="journey">
          <h2 id="journey" className={styles.panelTitle}>Donation Journey</h2>
          <ol className={styles.timeline}>
            {given.slice(0, 6).map((d, i) => (
              <li key={d.id} className={styles.timelineItem}>
                <div className={`${styles.timelineDot} ${i === 0 ? styles.dotEmergency : styles.dotStored}`} />
                <div className={styles.timelineMeta}><span>{day(d.date)}</span><span>{i === given.length - 1 ? 'First donation' : i === 0 ? 'Latest' : ''}</span></div>
                <span className={styles.facility}>{d.centre?.name.replace(' (demo)', '') ?? 'Blood bank'}</span>
                <span className={styles.context}>{d.centre?.city ?? 'Recorded by staff'}</span>
              </li>
            ))}
          </ol>
          {data && given.length === 0 && <div className={styles.none}><p>Your journey starts with your first donation.</p><Button size="sm" href="/dashboard/donor/donate">Donate Now</Button></div>}
          {given.length > 6 && <Button variant="ghost" size="sm" href="/dashboard/donor/history">See all {given.length}</Button>}
        </section>
        <div className={styles.panel}><BadgeGrid badges={all} /></div>
      </div>
      {next && data && (
        <div className={styles.milestoneBox}>
          <div className={styles.milestoneHeader}><span>Next badge: {next.name}</span><span>{next.have} of {next.need}</span></div>
          <div className={styles.progressBar} role="progressbar" aria-label={next.name} aria-valuenow={next.have} aria-valuemin={0} aria-valuemax={next.need}><div className={styles.progressFill} style={{ width: `${(100 * next.have) / next.need}%` }} /></div>
          <p className={styles.fine}>{plural(next.need - next.have, 'more donation')} to go. {next.rule}.</p>
        </div>
      )}
      {data && <DonationHeatmap donations={data} rest={me.sex === 'male' ? 90 : 120} />}
    </div>
  );
}
