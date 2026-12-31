'use client';

import React, { useEffect, useState } from 'react';
import { api, useApi, type Centres, type Me } from '@/lib/api';
import { isoDay, nice } from '@/lib/format';
import { useAction } from '@/lib/useAction';
import BloodTypeBadge from '../BloodTypeBadge/BloodTypeBadge';
import Button from '../Button/Button';
import Field, { Form } from '../Field/Field';
import styles from './BookingForm.module.css';

/** The days a donor may book: from the end of the rest, for 60 days. The server checks the same. */
export function bookable(me: Me) {
  const first = me.eligible_from ?? isoDay();
  const d = new Date(`${first}T12:00`); d.setDate(d.getDate() + 60);
  return { first, last: d.toISOString().slice(0, 10) };
}
export const slotText = (slot: string) => { const [h, m] = slot.split(':').map(Number); return `${slot} to ${String(h + 1).padStart(2, '0')}:${String(m).padStart(2, '0')}`; };

export default function BookingForm({ me, date, onDate, booked, button }: { me: Me; date: string; onDate: (d: string) => void; booked: () => Promise<void>; button: string }) {
  const { data } = useApi<Centres>('/public/centres');
  const { busy, error, run } = useAction();
  const { first, last } = bookable(me);
  const [centre, setCentre] = useState<number>();
  // Only while nothing has been chosen, even if the choice was made a moment ago
  useEffect(() => { if (data) setCentre((chosen) => chosen ?? me.centre_id ?? data.centres.find((c) => c.city === me.city)?.id ?? data.centres[0]?.id); }, [data, me]);
  const bad = error?.fields ?? {};
  return (
    <Form className={styles.form} error={error} submit={(v) => void run(async () => { await api('POST', '/donations', { date: v.date, slot: v.slot, centre_id: centre ?? null }); await booked(); })}>
      <div className={styles.group}><span>Your blood group</span><BloodTypeBadge type={me.blood_group} /><span className="sr">{nice(me.blood_group)}</span></div>
      <Field label="Donation centre" error={bad.centre_id}>{(p) => <select {...p} value={centre ?? ''} onChange={(e) => setCentre(Number(e.target.value))}>{data?.centres.map((c) => <option key={c.id} value={c.id}>{c.name}, {c.city}</option>)}</select>}</Field>
      <Field label="Date" error={bad.date}>{(p) => <input {...p} name="date" type="date" min={first} max={last} value={date} onChange={(e) => onDate(e.target.value)} />}</Field>
      <Field label="Time" error={bad.slot}>{(p) => <select {...p} name="slot">{(data?.slots ?? []).map((s) => <option key={s} value={s}>{slotText(s)}</option>)}</select>}</Field>
      {error && <p role="alert" className={styles.error}>{error.message}</p>}
      <Button type="submit" fullWidth loading={busy} disabled={!date || !data}>{button}</Button>
    </Form>
  );
}
