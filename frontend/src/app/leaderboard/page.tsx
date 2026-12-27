'use client';

import React, { useState } from 'react';
import TopNav from '@/components/TopNav/TopNav';
import Footer from '@/components/Footer/Footer';
import DataTable from '@/components/DataTable/DataTable';
import BloodTypeBadge from '@/components/BloodTypeBadge/BloodTypeBadge';
import Button from '@/components/Button/Button';
import ServerNotice from '@/components/Notice/Notice';
import { api, useApi, type Group } from '@/lib/api';
import { plural } from '@/lib/format';
import { useSession } from '@/lib/session';
import { useAction } from '@/lib/useAction';
import styles from './leaderboard.module.css';

interface Row { rank: number; label: string; blood_group: Group; donations: number }
const RANGES = [['all', 'All Time'], ['year', 'This Year'], ['month', 'This Month']] as const;

export default function LeaderboardPage() {
  const [range, setRange] = useState<'all' | 'year' | 'month'>('all');
  const { data, error, reload } = useApi<Row[]>(`/public/leaderboard?range=${range}`);
  const { me, refresh } = useSession();
  const { busy, error: failed, run } = useAction();
  const join = (on: boolean) => void run(async () => { await api('PATCH', '/me', { leaderboard: on }); await Promise.all([refresh(), reload()]); });

  const top = data?.slice(0, 3) ?? [];
  // Second, first, third: the winner stands in the middle.
  const podium = [[top[1], styles.rank2], [top[0], styles.rank1], [top[2], styles.rank3]] as const;
  const mine = me?.public_label;
  const columns = [
    { key: 'rank' as const, header: 'Rank', render: (v: number) => <strong className={styles.mono}>#{v}</strong> },
    { key: 'label' as const, header: 'Made-up Name', render: (v: string) => <>{v}{v === mine && <span className={styles.you}>You</span>}</> },
    { key: 'blood_group' as const, header: 'Type', render: (v: Group) => <BloodTypeBadge type={v} size="sm" /> },
    { key: 'donations' as const, header: 'Donations', render: (v: number) => <span className={styles.mono}>{v}</span> },
  ];

  return (
    <div className={styles.container}>
      <TopNav />
      <main id="main" tabIndex={-1} className={styles.content}>
        <div className={styles.header}><h1 className={styles.title}>Community Leaderboard</h1><p className={styles.subtitle}>Completed donations of donors who chose to take part, under made-up names.</p></div>
        <div className={styles.filterRow} role="group" aria-label="Period">{RANGES.map(([key, label]) => <button key={key} aria-pressed={range === key} onClick={() => setRange(key)} className={`${styles.chip} ${range === key ? styles.chipActive : ''}`}>{label}</button>)}</div>
        <ServerNotice error={error} waiting={!data} stale={!!data} retry={() => void reload()} />
        {!data && !error && <div className={styles.podiumSkeleton} />}
        {top.length === 3 && (
          <div className={styles.podium}>
            {podium.map(([d, place]) => (
              <div key={d.label} className={`${styles.podiumCard} ${place}`}>
                <span className={styles.podiumNumber}>#{d.rank}</span>
                <div className={styles.avatar} aria-hidden="true">{d.label.split(' ')[1]?.[0]}</div>
                <span className={styles.donorName}>{d.label}</span>
                {d.label === mine && <span className={styles.you}>You</span>}
                <BloodTypeBadge type={d.blood_group} size="sm" />
                <div className={styles.donorMetric}><strong>{d.donations}</strong> {d.donations === 1 ? 'donation' : 'donations'}</div>
              </div>
            ))}
          </div>
        )}
        {(data === undefined || data.length > 3 || (data.length > 0 && data.length < 3)) && <DataTable data={(data && data.length > 3 ? data.slice(3) : data) ?? []} columns={columns} loading={!data && !error} loadingRows={10} />}
        {data?.length === 0 && <p className={styles.empty}>{range === 'all' ? 'Nobody has joined yet. You could be the first.' : 'No donation from a participant in this period yet.'}</p>}
        <div className={styles.ctaBox}>
          {me?.role === 'donor' ? (mine ? <>
            <h2>You appear as {mine}</h2>
            <p>{me.donations ? `With ${plural(me.donations, 'donation')} recorded.` : 'You will be listed after your first recorded donation.'} Leaving removes the name at once.</p>
            <Button variant="outline" loading={busy} onClick={() => join(false)}>Leave the Leaderboard</Button>
          </> : <>
            <h2>Want to see where you rank?</h2>
            <p>You get a made-up name. Others see only that name, your blood group and your number of donations.</p>
            <Button loading={busy} onClick={() => join(true)}>Join the Leaderboard</Button>
          </>) : <>
            <h2>Want to see where you rank?</h2>
            <p>Donors choose whether to take part, and can leave at any time.</p>
            {me === null && <div className={styles.ctaRow}><Button href="/login">Sign In</Button><Button variant="outline" href="/register">Register Now</Button></div>}
          </>}
          {failed && <p role="alert" style={{ color: 'var(--crimson-text)' }}>{failed.message}</p>}
        </div>
      </main>
      <Footer />
    </div>
  );
}
