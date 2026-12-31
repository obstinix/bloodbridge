'use client';

import React, { useEffect, useState } from 'react';
import Button from '@/components/Button/Button';
import DonorCard from '@/components/DonorCard/DonorCard';
import ServerNotice from '@/components/Notice/Notice';
import { useApi, type Card } from '@/lib/api';
import { day } from '@/lib/format';
import styles from './donor-card.module.css';

const GUIDE = [
  ['Save it', 'Download both sides as one picture, so you have it without a connection.'],
  ['Show it', 'Bring it with a photo ID when you visit a donation centre. It does not replace the ID.'],
  ['Scan it', 'The code opens a page that says whether the card is current. It never shows your name, group or number.'],
];

export default function DonorCardPage() {
  const { data, error, reload } = useApi<Card>('/me/card');
  const [link, setLink] = useState('');
  const [shared, setShared] = useState('');
  useEffect(() => { if (data) setLink(`${location.origin}${process.env.NEXT_PUBLIC_BASE_PATH}/verify/?card=${encodeURIComponent(data.code)}`); }, [data]);
  const share = async () => {
    try {
      if (navigator.share) await navigator.share({ title: 'BloodBridge donor card', url: link });
      else { await navigator.clipboard.writeText(link); setShared('Link copied. It confirms the card without naming you.'); }
    } catch (e) { if ((e as Error).name !== 'AbortError') setShared(`Copying was blocked. The link is ${link}`); }
  };
  return (
    <div className={styles.content}>
      <div className={styles.header}><h1 className={styles.title}>Your Donor Card</h1><p className={styles.subtitle}>Press it, or drag it sideways, to turn it over. Anyone can scan the code to check that it is current.</p></div>
      <ServerNotice error={error} waiting={!data} stale={!!data} retry={() => void reload()} />
      <div className={styles.cardWrapper}>
        {data && <DonorCard card={data} download />}
        {!data && !error && <div className={styles.skeleton} />}
      </div>
      <div className={styles.btnRow}><Button variant="outline" disabled={!link} onClick={() => void share()}>Share Check Link</Button><Button variant="ghost" disabled={!data} href={data ? `/verify/?card=${encodeURIComponent(data.code)}` : '/verify/'}>See What a Scan Shows</Button></div>
      <p role="status" className={styles.shared}>{shared}</p>
      {data && (
        <dl className={styles.infoSummary}>
          <div className={styles.infoCol}><dt className={styles.infoLabel}>Donor</dt><dd className={styles.infoVal}>{data.name}</dd></div>
          <div className={styles.infoCol}><dt className={styles.infoLabel}>Status</dt><dd className={styles.infoVal} style={{ color: data.confirmed_by_staff ? 'var(--status-adequate)' : 'var(--status-low)' }}>{data.confirmed_by_staff ? 'Confirmed by staff' : 'Not yet met by staff'}</dd></div>
          <div className={styles.infoCol}><dt className={styles.infoLabel}>Registered</dt><dd className={styles.infoVal}>{day(data.since)}</dd></div>
        </dl>
      )}
      <section className={styles.guideSection} aria-labelledby="guide">
        <h2 id="guide" className={styles.guideTitle}>How to use your card</h2>
        <div className={styles.guideGrid}>{GUIDE.map(([title, text], i) => <div key={title} className={styles.guideCard}><span className={styles.guideNum} aria-hidden="true">0{i + 1}</span><h3 className={styles.guideCardTitle}>{title}</h3><p className={styles.guideCardDesc}>{text}</p></div>)}</div>
      </section>
    </div>
  );
}
