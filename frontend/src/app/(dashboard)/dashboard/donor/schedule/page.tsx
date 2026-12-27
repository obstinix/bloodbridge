'use client';

import React, { useMemo, useState } from 'react';
import Button from '@/components/Button/Button';
import BookingForm, { bookable, slotText } from '@/components/BookingForm/BookingForm';
import Confirm from '@/components/Confirm/Confirm';
import ServerNotice from '@/components/Notice/Notice';
import { api, useApi, type Donation } from '@/lib/api';
import { day, daysFrom, isoDay } from '@/lib/format';
import { useSession } from '@/lib/session';
import styles from './schedule.module.css';

const iso = (y: number, m: number, d: number) => `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

/** A calendar file, so the visit lands in the donor's own calendar with a reminder the day before. */
function saveCalendar(d: Donation) {
  const at = d.date.replace(/-/g, ''), [h, m] = (d.slot ?? '09:00').split(':');
  const text = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//BloodBridge//EN', 'BEGIN:VEVENT', `UID:donation-${d.id}@bloodbridge`, `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d{3}/g, '')}`,
    `DTSTART;TZID=Asia/Kolkata:${at}T${h}${m}00`, `DTEND;TZID=Asia/Kolkata:${at}T${String(Number(h) + 1).padStart(2, '0')}${m}00`, 'SUMMARY:Give blood', d.centre ? `LOCATION:${d.centre.name}\\, ${d.centre.city}` : '', 'DESCRIPTION:Bring a photo ID\\, and eat and drink before you come.',
    'BEGIN:VALARM', 'TRIGGER:-P1D', 'ACTION:DISPLAY', 'DESCRIPTION:Give blood tomorrow', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].filter(Boolean).join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/calendar;charset=utf-8' })); a.download = `give-blood-${d.date}.ics`; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export default function SchedulePage() {
  const { me: user, refresh } = useSession();
  const me = user!;
  const { data, error, reload } = useApi<Donation[]>('/donations');
  const { first, last } = bookable(me);
  const [date, setDate] = useState('');
  const booked = data?.find((d) => d.status === 'scheduled');
  const wait = me.eligible_from ? -daysFrom(me.eligible_from) : 0;
  const today = isoDay();
  const open = (d: string) => d >= first && d <= last && !booked;
  const both = async () => { await Promise.all([reload(), refresh()]); };

  const strip = useMemo(() => Array.from({ length: 28 }, (_, i) => isoDay(i)), []);
  // Three months, starting with the one that has the first possible day
  const months = [0, 1, 2].map((n) => { const [y, m] = first.split('-').map(Number); const d = new Date(y, m - 1 + n, 1); return { y: d.getFullYear(), m: d.getMonth() }; });

  const label = (d: string) => `${day(d)}${d === booked?.date ? ', your visit' : open(d) ? '' : ', not available'}`;

  return (
    <div className={styles.container}>
      <div className={styles.header}>
        <h1 className={styles.title}>Schedule a Donation</h1>
        <p className={styles.subtitle}>{me.last_donation ? `Your last donation was on ${day(me.last_donation)}. ` : ''}{me.sex === 'male' ? 'Men wait 90 days' : 'Women wait 120 days'} between donations under India&apos;s national guidelines, and you can book up to 60 days ahead.</p>
        <span className={`${styles.state} ${wait > 0 ? '' : styles.ready}`}>{wait > 0 ? `You can give again from ${day(me.eligible_from!)}` : '✓ You can give now'}</span>
      </div>
      <ServerNotice error={error} waiting={!data} stale={!!data} retry={() => void reload()} />
      <div className={styles.timelineRow}>
        <div className={styles.timelineStrip}>
          <h2 className={styles.timelineHeading}>Next 4 Weeks</h2>
          <div className={styles.timelineScroll} role="group" aria-label="Next four weeks">
            {strip.map((d) => (
              <button key={d} disabled={!open(d)} aria-pressed={date === d} onClick={() => setDate(d)} className={[styles.timelineCell, d === today && styles.timelineCellToday, open(d) ? styles.timelineCellEligible : styles.timelineCellDimmed, (date === d || d === booked?.date) && styles.timelineCellSelected].filter(Boolean).join(' ')}>
                <span className={styles.timelineDay}>{Number(d.slice(8))}</span>{' '}<span className={styles.timelineMonth}>{new Date(`${d}T12:00`).toLocaleDateString('en-IN', { month: 'short' })}</span><span className="sr">{d === booked?.date ? ', your visit' : open(d) ? '' : ', not available'}</span>
              </button>
            ))}
          </div>
        </div>
        <div className={styles.countdownCard}><span className={styles.countdownLabel}>{wait > 0 ? 'You can give in' : 'You can give'}</span><span className={styles.countdownValue}>{wait > 0 ? wait : '✓'}</span><span className={styles.countdownUnit}>{wait > 0 ? (wait === 1 ? 'day' : 'days') : 'now'}</span></div>
      </div>
      {booked && (
        <section className={styles.appointmentsSection} aria-labelledby="visit">
          <h2 id="visit" className={styles.sectionTitle}>Your Visit</h2>
          <div className={styles.appItem}>
            <div className={styles.appDetails}><span className={styles.appDate}>{day(booked.date)}{booked.slot && `, ${slotText(booked.slot)}`}</span><span className={styles.appCenter}>{booked.centre ? `${booked.centre.name}, ${booked.centre.city}` : 'Blood bank'}. Bring a photo ID, and eat and drink before you come.</span></div>
            <div className={styles.appActions}><Button variant="outline" size="sm" onClick={() => saveCalendar(booked)}>Add to Calendar</Button><Confirm label="Cancel Visit" ask="Cancel this visit?" yes="Yes, cancel" variant="ghost" act={async () => { await api('POST', `/donations/${booked.id}/cancel`); await both(); }} /></div>
          </div>
        </section>
      )}
      <div className={styles.layout}>
        <div className={styles.calendarSection}>
          <div className={styles.months}>
            {months.map(({ y, m }) => (
              <div key={`${y}-${m}`} className={styles.month}>
                <h2 className={styles.monthTitle}>{new Date(y, m, 1).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}</h2>
                <div className={styles.calendarGrid} role="group" aria-label={new Date(y, m, 1).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}>
                  {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((n, i) => <div key={i} className={styles.dayName} aria-hidden="true">{n}</div>)}
                  {Array.from({ length: new Date(y, m, 1).getDay() }, (_, i) => <span key={`gap${i}`} />)}
                  {Array.from({ length: new Date(y, m + 1, 0).getDate() }, (_, i) => iso(y, m, i + 1)).map((d) => (
                    <button key={d} disabled={!open(d)} aria-label={label(d)} aria-pressed={date === d} onClick={() => setDate(d)} className={[styles.dayCell, d === today && styles.dayToday, open(d) ? styles.dayEligible : styles.dayIneligible, (date === d || d === booked?.date) && styles.daySelected].filter(Boolean).join(' ')}>{Number(d.slice(8))}</button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
        <section className={styles.formSection} aria-labelledby="book">
          <h2 id="book" className={styles.sectionTitle}>{booked ? 'One Visit at a Time' : 'Book a Visit'}</h2>
          {booked ? <p className={styles.subtitle}>Cancel your visit above if you want to choose another day.</p>
            : data && <><p className={styles.subtitle}>Choose a day in the calendar, or type it here.</p><BookingForm me={me} date={date} onDate={setDate} button="Book Appointment" booked={async () => { await both(); setDate(''); }} /></>}
        </section>
      </div>
    </div>
  );
}
