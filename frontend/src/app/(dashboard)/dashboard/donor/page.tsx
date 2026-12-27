'use client';

import React, { useState } from 'react';
import Button from '@/components/Button/Button';
import Count from '@/components/Count/Count';
import DataTable from '@/components/DataTable/DataTable';
import DonorQRCard from '@/components/DonorQRCard/DonorQRCard';
import LiveBadge from '@/components/LiveBadge/LiveBadge';
import ServerNotice from '@/components/Notice/Notice';
import RequestCard from '@/components/RequestCard/RequestCard';
import StatsCard from '@/components/StatsCard/StatsCard';
import { useCardTilt } from '@/hooks/useCardTilt';
import { api, useApi, type Card, type Donation, type Me, type Opportunity } from '@/lib/api';
import { ago, by, day, daysFrom, nice, place, plural } from '@/lib/format';
import { useSession } from '@/lib/session';
import { useAction } from '@/lib/useAction';
import styles from './donor.module.css';

function TiltCard({ children }: { children: React.ReactNode }) {
  const { ref, onMouseMove, onMouseLeave } = useCardTilt(6);
  return <div ref={ref} onMouseMove={onMouseMove} onMouseLeave={onMouseLeave} className="tilt-card">{children}</div>;
}

/** Offering shares a name and number, so it asks once more and can be taken back. */
function Offer({ request, me, changed }: { request: Opportunity; me: Me; changed: () => Promise<void> }) {
  const [asking, setAsking] = useState(false);
  const { busy, error, run } = useAction();
  const send = (method: string) => run(async () => { await api(method, `/requests/${request.id}/offer`); await changed(); setAsking(false); });
  const problem = error && <p className={styles.offerError} role="alert">{error.message}</p>;
  if (request.offered) return <div className={styles.offer}><p className={styles.offered}>✓ {request.hospital} can now see your name and number.</p><Button variant="ghost" size="sm" loading={busy} onClick={() => void send('DELETE')}>Withdraw</Button>{problem}</div>;
  if (asking) return <div className={styles.offer}><p>Share your name and number with this hospital?</p><Button size="sm" loading={busy} autoFocus onClick={() => void send('POST')}>Yes, share</Button><Button variant="ghost" size="sm" onClick={() => setAsking(false)}>Not now</Button>{problem}</div>;
  if (me.eligible_from) return <p className={styles.offerNote}>You can offer from {day(me.eligible_from)}</p>;
  if (!me.available) return <p className={styles.offerNote}>You are marked as unavailable</p>;
  return <Button size="sm" onClick={() => setAsking(true)}>Offer Help</Button>;
}

const columns = [
  { key: 'date' as const, header: 'Date', sortable: true, render: (v: string) => <span className={styles.nowrap}>{day(v)}</span> },
  { key: 'centre' as const, header: 'Location', render: (v: Donation['centre']) => (v ? `${v.name.replace(' (demo)', '')}, ${v.city}` : 'Blood bank') },
  { key: 'status' as const, header: 'Status', render: (v: string) => <span className={v === 'completed' ? styles.good : styles.muted}>{v === 'completed' ? 'Received' : 'Cancelled'}</span> },
];

export default function DonorDashboard() {
  const me = useSession().me!;
  const donations = useApi<Donation[]>('/donations');
  const needs = useApi<Opportunity[]>('/opportunities');
  const card = useApi<Card>('/me/card');
  const [all, setAll] = useState(false);

  const past = donations.data?.filter((d) => d.status !== 'scheduled');
  const booked = donations.data?.find((d) => d.status === 'scheduled');
  const wait = me.eligible_from ? -daysFrom(me.eligible_from) : 0;
  const since = me.last_donation ? daysFrom(me.last_donation) : undefined;
  const shown = all ? needs.data : needs.data?.slice(0, 3);
  const failed = donations.error ?? needs.error ?? card.error;
  const retry = () => { void donations.reload(); void needs.reload(); void card.reload(); };

  return (
    <div>
      <div className={styles.header}>
        <h1 className={styles.title}>Welcome back, {me.name}</h1>
        <p className={styles.subtitle}>{me.donations ? `You have given blood ${me.donations === 1 ? 'once' : `${me.donations} times`}. Thank you.` : 'Your first donation will appear here once the blood bank records it.'}</p>
      </div>
      <ServerNotice error={failed} waiting={!donations.data || !needs.data} stale={!!donations.data} retry={retry} />

      <div className={`${styles.statsGrid} stagger`}>
        <TiltCard><StatsCard value={<Count value={me.donations} duration={900} />} label="Total Donations" status="adequate" /></TiltCard>
        <TiltCard><StatsCard value={since === undefined ? 'None yet' : <><Count value={since} duration={900} /> days</>} label="Since Last Donation" status="adequate" /></TiltCard>
        <TiltCard><StatsCard value={wait > 0 ? <><Count value={wait} duration={900} /> {wait === 1 ? 'day' : 'days'}</> : 'You can now'} label={wait > 0 ? 'Until You Can Give Again' : 'Ready to Give?'} status={wait > 0 ? 'low' : 'adequate'} /></TiltCard>
        <TiltCard><StatsCard value={<>up to <Count value={me.donations * 3} duration={900} /></>} label="People You Could Have Helped" status="critical" /></TiltCard>
      </div>

      <div className={styles.rowSplit}>
        <section className={styles.historyContainer} aria-labelledby="history">
          <h2 id="history" className={styles.sectionTitle}>Recent Donation History</h2>
          <DataTable data={past?.slice(0, 5) ?? []} columns={columns} loading={!past && !donations.error} emptyTitle="No donations yet" emptyMessage="Offer to help with a request below, or book a visit." />
        </section>
        <div className={styles.qrContainer}>
          {card.data ? <DonorQRCard name={card.data.name} bloodType={card.data.blood_group} code={card.data.code} since={card.data.since} donations={card.data.donations} confirmed={card.data.confirmed_by_staff} /> : <div className={styles.cardSkeleton} />}
          <Button variant="outline" size="sm" href="/donor-card">Expand Donor Card</Button>
        </div>
      </div>

      <section id="requests" className={styles.section} aria-labelledby="needs">
        <div className={styles.sectionHeader}>
          <div className={styles.sectionHeaderLeft}><h2 id="needs" className={styles.sectionTitle}>Emergency Requests Matching {nice(me.blood_group)}</h2><LiveBadge source={needs} /></div>
          {needs.data && needs.data.length > 3 && <button className={styles.more} onClick={() => setAll(!all)} aria-expanded={all}>{all ? 'Show the 3 most urgent' : `Show all ${needs.data.length} requests →`}</button>}
        </div>
        <div className={styles.requestsGrid}>
          {!needs.data && !needs.error && [0, 1, 2].map((i) => <div key={i} className={styles.requestSkeleton} />)}
          {shown?.map((r) => (
            <RequestCard key={r.id} id={r.id} bloodType={r.blood_group} unitsNeeded={r.units} urgency={r.urgency} hospital={r.hospital} location={`${place(r.distance_km, r.city)}, ${by(r.needed_by)}`} postedAt={ago(r.created_at)}>
              <Offer request={r} me={me} changed={needs.reload} />
            </RequestCard>
          ))}
        </div>
        {needs.data?.length === 0 && <p className={styles.empty}>No open request can use {nice(me.blood_group)} right now. New ones appear here by themselves.</p>}
      </section>

      <section className={styles.remindersCard} aria-labelledby="timeline">
        <div className={styles.remindersLeft}>
          <h2 id="timeline" className={styles.sectionTitle}>Your Donation Eligibility Timeline</h2>
          <ul className={styles.reminderList}>
            <li className={styles.reminderItem}><span className={styles.checkIcon}>{me.last_donation ? '✓' : '○'}</span> {me.last_donation ? `Last donation: ${day(me.last_donation)}` : 'No donation recorded yet'}</li>
            <li className={styles.reminderItem}><span className={me.eligible_from ? styles.nextIcon : styles.checkIcon}>{me.eligible_from ? '➔' : '✓'}</span> {me.eligible_from ? `You can give again from ${day(me.eligible_from)}` : 'Rested long enough to give'}</li>
            <li className={styles.reminderItem}><span className={booked ? styles.checkIcon : styles.nextIcon}>{booked ? '✓' : '➔'}</span> {booked ? `Booked for ${day(booked.date)}` : 'Next: book a visit'}</li>
          </ul>
          <p className={styles.rule}>Men wait 90 days between donations and women 120, under India&apos;s national guidelines. Staff make the final check on the day.</p>
        </div>
        <Button href="/dashboard/donor/schedule">{booked ? 'View Appointment' : 'Schedule Appointment'}</Button>
      </section>
    </div>
  );
}
