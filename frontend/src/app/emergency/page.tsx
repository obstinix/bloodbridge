'use client';

import React, { useState } from 'react';
import TopNav from '@/components/TopNav/TopNav';
import Footer from '@/components/Footer/Footer';
import Button from '@/components/Button/Button';
import LiveBadge from '@/components/LiveBadge/LiveBadge';
import ServerNotice from '@/components/Notice/Notice';
import Offer from '@/components/Offer/Offer';
import RequestCard from '@/components/RequestCard/RequestCard';
import { useApi, type BloodRequest, type Group, type Opportunity, type Urgency } from '@/lib/api';
import { ago, by, GROUPS, nice, place } from '@/lib/format';
import { useSession } from '@/lib/session';
import styles from './emergency.module.css';

const EDGE: Record<Urgency, string> = { critical: 'var(--status-critical)', urgent: 'var(--status-low)', routine: 'var(--status-adequate)' };

export default function EmergencyPage() {
  const { me } = useSession();
  const donor = me?.role === 'donor';
  const all = useApi<BloodRequest[]>('/public/requests');
  const mine = useApi<Opportunity[]>(donor ? '/opportunities' : null);
  const [urgency, setUrgency] = useState<'all' | Urgency>('all');
  const [group, setGroup] = useState<'all' | Group>('all');
  const [reach, setReach] = useState('all');

  const match = (id: number) => mine.data?.find((o) => o.id === id);
  const shown = all.data?.filter((r) => {
    const km = match(r.id)?.distance_km;
    return (urgency === 'all' || r.urgency === urgency) && (group === 'all' || r.blood_group === group)
      && (reach === 'all' || (km !== undefined && (reach === 'mine' || km <= Number(reach))));
  });
  const clear = () => { setUrgency('all'); setGroup('all'); setReach('all'); };

  return (
    <div className={styles.container}>
      <TopNav />
      <main id="main" tabIndex={-1}>
        <div className={styles.banner}>
          <div className={styles.bannerContent}>
            <div className={styles.bannerTitleGroup}><h1 className={styles.bannerTitle}>Emergency Blood Requests</h1><span className={styles.countBadge}>{all.data ? all.data.length : '–'} open</span></div>
            <LiveBadge source={all} />
          </div>
        </div>
        <div className={styles.content}>
          <ServerNotice error={all.error ?? mine.error} waiting={!all.data} stale={!!all.data} retry={() => { void all.reload(); void mine.reload(); }} />
          <div className={styles.filterRow}>
            <div className={styles.chips} role="group" aria-label="Urgency">
              {(['all', 'critical', 'urgent', 'routine'] as const).map((u) => (
                <button key={u} aria-pressed={urgency === u} onClick={() => setUrgency(u)} className={`${styles.chip} ${urgency === u ? styles.chipActive : ''}`} style={urgency === u && u !== 'all' ? { borderColor: EDGE[u] } : undefined}>{u === 'all' ? 'All Requests' : u}</button>
              ))}
            </div>
            <div className={styles.selectors}>
              <select aria-label="Blood group" className={styles.select} value={group} onChange={(e) => setGroup(e.target.value as Group)}>
                <option value="all">All Blood Types</option>{GROUPS.map((g) => <option key={g} value={g}>{nice(g)}</option>)}
              </select>
              {donor && <select aria-label="Distance" className={styles.select} value={reach} onChange={(e) => setReach(e.target.value)}>
                <option value="all">Any Distance</option><option value="mine">Ones I can help</option><option value="0">In my city</option><option value="250">Within 250 km</option><option value="1000">Within 1,000 km</option>
              </select>}
            </div>
          </div>
          <h2 className="sr">Open requests</h2>
          <div className={styles.feed}>
            {!all.data && !all.error && [0, 1, 2].map((i) => <div key={i} className={styles.skeleton} />)}
            {shown?.map((r) => {
              const o = match(r.id);
              return (
                <div key={r.id} className={styles.feedCard}>
                  <RequestCard id={r.id} bloodType={r.blood_group} unitsNeeded={r.units} urgency={r.urgency} hospital={r.hospital} location={`${o ? place(o.distance_km, r.city) : r.city}, ${by(r.needed_by)}`} postedAt={ago(r.created_at)}>
                    {o && me ? <Offer request={o} me={me} changed={mine.reload} /> : donor ? mine.data && <span className={styles.note}>{nice(me.blood_group)} cannot help here</span> : me === null && <Button size="sm" href="/login">Offer Help</Button>}
                  </RequestCard>
                </div>
              );
            })}
          </div>
          {all.data?.length === 0 && <p className={styles.empty}>No hospital is waiting for blood right now. New requests appear here by themselves.</p>}
          {!!all.data?.length && shown?.length === 0 && <p className={styles.empty}>No open request matches these filters. <button onClick={clear}>Show all requests</button></p>}
        </div>
      </main>
      <Footer />
    </div>
  );
}
