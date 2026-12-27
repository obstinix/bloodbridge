'use client';

import React, { useEffect, useMemo, useRef } from 'react';
import type { Donation } from '@/lib/api';
import { day, isoDay } from '@/lib/format';
import styles from './DonationHeatmap.module.css';

/** The last 53 weeks: the days blood was given, and the rest that followed each one. */
export default function DonationHeatmap({ donations, rest }: { donations: Donation[]; rest: number }) {
  const wrapper = useRef<HTMLDivElement>(null);
  useEffect(() => { if (wrapper.current) wrapper.current.scrollLeft = wrapper.current.scrollWidth; }, []);
  const squares = useMemo(() => {
    const given = donations.filter((d) => d.status === 'completed').map((d) => d.date);
    const today = new Date();
    const total = 52 * 7 + today.getDay() + 1; // columns are weeks that start on Sunday, and today is the last square
    return Array.from({ length: total }, (_, i) => {
      const iso = isoDay(i - total + 1);
      const gave = given.includes(iso);
      const resting = !gave && given.some((g) => { const n = (new Date(iso).getTime() - new Date(g).getTime()) / 86_400_000; return n > 0 && n < rest; });
      return { iso, level: gave ? 4 : resting ? 1 : 0, text: `${day(iso)}: ${gave ? 'gave blood' : resting ? 'resting after a donation' : 'nothing recorded'}` };
    });
  }, [donations, rest]);
  const count = squares.filter((s) => s.level === 4).length;
  return (
    <div className={styles.container}>
      <div className={styles.header}><div><h2 className={styles.title}>Donation Calendar</h2><span className={styles.subtitle}>The past year, with {rest} days of rest after each donation</span></div></div>
      <div ref={wrapper} className={styles.calendarWrapper} tabIndex={0} role="img" aria-label={`${count} ${count === 1 ? 'donation' : 'donations'} in the past year`}>
        <div className={styles.grid}>{squares.map((s) => <div key={s.iso} className={`${styles.square} ${styles[`level${s.level}`]}`} title={s.text} />)}</div>
      </div>
      <div className={styles.legend}>
        {[[0, 'Nothing recorded'], [1, 'Resting'], [4, 'Gave blood']].map(([level, label]) => <span key={level} className={styles.key}><span className={`${styles.square} ${styles[`level${level}`]}`} />{label}</span>)}
      </div>
    </div>
  );
}
