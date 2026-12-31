'use client';

import React, { useState } from 'react';
import Button from '@/components/Button/Button';
import BloodTypeBadge from '@/components/BloodTypeBadge/BloodTypeBadge';
import BookingForm, { bookable, slotText } from '@/components/BookingForm/BookingForm';
import ServerNotice from '@/components/Notice/Notice';
import Offer from '@/components/Offer/Offer';
import { useApi, type Donation, type Opportunity } from '@/lib/api';
import { by, day, nice, place, plural } from '@/lib/format';
import { useSession } from '@/lib/session';
import styles from './donate.module.css';

export default function DonatePage() {
  const { me: user, refresh } = useSession();
  const me = user!;
  const needs = useApi<Opportunity[]>('/opportunities');
  const visits = useApi<Donation[]>('/donations');
  const [date, setDate] = useState(bookable(me).first);
  const [done, setDone] = useState(false);
  const booked = visits.data?.find((d) => d.status === 'scheduled');

  return (
    <div className={styles.container}>
      <div className={styles.header}><h1 className={styles.title}>Donate now</h1><p className={styles.subtitle}>Offer to help a hospital that is waiting, or book a visit so the blood bank stays stocked.</p></div>
      <ServerNotice error={needs.error ?? visits.error} waiting={!needs.data || !visits.data} stale={!!needs.data} retry={() => { void needs.reload(); void visits.reload(); }} />
      {me.eligible_from && <p className={styles.wait}>You are resting until {day(me.eligible_from)}. You can book a visit from that day, and offer to help then.</p>}
      <div className={styles.layout}>
        <section className={styles.requestsSection} aria-labelledby="needs">
          <h2 id="needs" className={styles.sectionTitle}>Requests {nice(me.blood_group)} can answer</h2>
          {needs.data?.length === 0 && <p className={styles.quiet}>No open request can use {nice(me.blood_group)}{me.max_km ? ` within ${me.max_km} km` : ''} right now. This list updates by itself.</p>}
          <div className={styles.requestsList}>
            {needs.data?.map((r) => (
              <div key={r.id} className={styles.requestItem}>
                <div className={styles.requestInfo}>
                  <span className={styles.requestHospital}>{r.hospital}</span>
                  <span className={styles.requestMeta}><BloodTypeBadge type={r.blood_group} size="sm" /> {plural(r.units, 'unit')}, {place(r.distance_km, r.city)}, {by(r.needed_by)}</span>
                  <span className={styles.requestMeta} style={{ textTransform: 'capitalize', color: r.urgency === 'critical' ? 'var(--crimson-text)' : r.urgency === 'urgent' ? 'var(--status-low)' : 'var(--status-adequate)' }}>{r.urgency}</span>
                </div>
                <Offer request={r} me={me} changed={needs.reload} />
              </div>
            ))}
          </div>
        </section>
        <section className={styles.formSection} aria-labelledby="visit">
          <h2 id="visit" className={styles.sectionTitle}>Book a visit</h2>
          {booked ? (
            <div className={styles.successBox} role="status">
              <span className={styles.successTitle}>{done ? '✓ Your visit is booked' : 'You have a visit booked'}</span>
              <p><strong>{day(booked.date)}</strong>{booked.slot && `, ${slotText(booked.slot)}`}{booked.centre && ` at ${booked.centre.name}, ${booked.centre.city}`}.</p>
              <p>Bring a photo ID, and eat and drink before you come.</p>
              <div><Button variant="outline" size="sm" href="/dashboard/donor/schedule">Change or cancel</Button></div>
            </div>
          ) : visits.data && <BookingForm me={me} date={date} onDate={setDate} button="Confirm visit" booked={async () => { await Promise.all([visits.reload(), refresh()]); setDone(true); }} />}
        </section>
      </div>
    </div>
  );
}
