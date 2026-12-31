'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import Button from '@/components/Button/Button';
import Count from '@/components/Count/Count';
import DataTable from '@/components/DataTable/DataTable';
import DonorCard from '@/components/DonorCard/DonorCard';
import RestClock from '@/components/graphs/RestClock';
import ServerNotice from '@/components/Notice/Notice';
import RequestCard from '@/components/RequestCard/RequestCard';
import StatsCard from '@/components/StatsCard/StatsCard';
import Offer from '@/components/Offer/Offer';
import { useApi, type Card, type Donation, type Opportunity } from '@/lib/api';
import { ago, by, day, daysFrom, describe, nice, place } from '@/lib/format';
import { useOverview, useSession } from '@/lib/session';
import styles from './donor.module.css';

const columns = [
  { key: 'date' as const, header: 'Date', sortable: true, render: (v: string) => <span className={styles.nowrap}>{day(v)}</span> },
  { key: 'centre' as const, header: 'Location', render: (v: Donation['centre']) => (v ? `${v.name.replace(' (demo)', '')}, ${v.city}` : 'Blood bank') },
  { key: 'status' as const, header: 'Status', render: (v: string) => <span className={v === 'completed' ? styles.good : styles.muted}>{v === 'completed' ? 'Received' : 'Cancelled'}</span> },
];

export default function DonorDashboard() {
  const me = useSession().me!, overview = useOverview();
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

  const first = me.name.split(' ')[0];
  return (
    <div>
      <div className={styles.hero}>
        <div className={styles.answer}>
          <p className={styles.hello}>Hello, {first}.</p>
          <h1 className={styles.now}>{wait > 0 ? <><Count value={wait} duration={900} /> more {wait === 1 ? 'day' : 'days'}</> : 'You can give now'}</h1>
          <p className={styles.why}>{wait > 0 ? `You have given blood ${me.donations === 1 ? 'once' : `${me.donations} times`}. Thank you. Your body is making new cells until ${day(me.eligible_from!)}.` : booked ? `Your visit is booked for ${day(booked.date)}.` : me.donations ? `You have given blood ${me.donations === 1 ? 'once' : `${me.donations} times`}, and you are rested. Thank you.` : 'Your first donation will appear here once the blood bank records it.'}</p>
          <div className={styles.act}><Button size="lg" href="/dashboard/donor/schedule">{booked ? 'View appointment' : wait > 0 ? 'Plan a visit' : 'Book a visit'}</Button><Button size="lg" variant="outline" href="/dashboard/donor/donate">Donate now</Button></div>
        </div>
        <div className={styles.cardSide}>
          {card.data ? <DonorCard card={card.data} download /> : <div className={styles.cardSkeleton} />}
          <Button variant="link" arrow href="/donor-card">Open your card</Button>
        </div>
      </div>
      <ServerNotice error={failed} waiting={!donations.data || !needs.data} stale={!!donations.data} retry={retry} />

      <section id="requests" className={styles.section} aria-labelledby="needs">
        <div className={styles.sectionHeader}>
          <div className={styles.sectionHeaderLeft}><h2 id="needs" className={styles.sectionTitle}>Emergency requests matching {nice(me.blood_group)}</h2></div>
          {needs.data && needs.data.length > 3 && <Button variant="link" onClick={() => setAll(!all)} aria-expanded={all}>{all ? 'Show the 3 most urgent' : `Show all ${needs.data.length} requests`}</Button>}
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

      <div className={`${styles.figures} stagger`}>
        <StatsCard value={<Count value={me.donations} duration={900} />} label="Total donations" />
        <StatsCard value={since === undefined ? 'None yet' : <><Count value={since} duration={900} /> days</>} label="Since last donation" />
        <StatsCard value={<>up to <Count value={me.donations * 3} duration={900} /></>} label="People you could have helped" />
      </div>

      <section className={styles.remindersCard} aria-labelledby="timeline">
        <div className={styles.remindersLeft}>
          <h2 id="timeline" className={styles.sectionTitle}>When you can give</h2>
          {donations.data && <RestClock me={me} donations={donations.data} />}
        </div>
        <div className={styles.next}>
          <ul className={styles.reminderList}>
            <li className={styles.reminderItem}><span className={styles.checkIcon}>{me.last_donation ? '✓' : '○'}</span> {me.last_donation ? `Last donation: ${day(me.last_donation)}` : 'No donation recorded yet'}</li>
            <li className={styles.reminderItem}><span className={me.eligible_from ? styles.nextIcon : styles.checkIcon}>{me.eligible_from ? '➔' : '✓'}</span> {me.eligible_from ? `You can give again from ${day(me.eligible_from)}` : 'Rested long enough to give'}</li>
            <li className={styles.reminderItem}><span className={booked ? styles.checkIcon : styles.nextIcon}>{booked ? '✓' : '➔'}</span> {booked ? `Booked for ${day(booked.date)}` : 'Next: book a visit'}</li>
          </ul>
          <p className={styles.rule}>Men wait 90 days between donations and women 120, under India&apos;s national guidelines. Staff make the final check on the day.</p>
          <Button href="/dashboard/donor/schedule">{booked ? 'View appointment' : 'Schedule appointment'}</Button>
        </div>
      </section>

      <div className={styles.below}>
        <section aria-labelledby="history">
          <h2 id="history" className={styles.sectionTitle}>Recent donation history</h2>
          <DataTable data={past?.slice(0, 5) ?? []} columns={columns} loading={!past && !donations.error} emptyTitle="No donations yet" emptyMessage="Offer to help with a request above, or book a visit." />
        </section>
        {overview.data && overview.data.activity.length > 0 && <section aria-labelledby="recent">
          <h2 id="recent" className={styles.sectionTitle}>Recent activity</h2>
          <ul className={styles.activity}>{overview.data.activity.slice(0, 5).map((a, i) => <li key={i}><Link href={a.kind === 'request' ? '/emergency' : '/inventory'}>{describe(a)}</Link><time dateTime={a.at}>{ago(a.at)}</time></li>)}</ul>
        </section>}
      </div>
    </div>
  );
}
