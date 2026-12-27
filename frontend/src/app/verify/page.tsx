'use client';

import React, { useEffect, useState } from 'react';
import TopNav from '@/components/TopNav/TopNav';
import Button from '@/components/Button/Button';
import ServerNotice from '@/components/Notice/Notice';
import { useApi } from '@/lib/api';
import styles from '../offline/offline.module.css';

/** Where a donor card's QR code leads. It confirms the card and shows nothing about the person. */
export default function VerifyPage() {
  const [code, setCode] = useState<string | null>();
  useEffect(() => setCode(new URLSearchParams(location.search).get('card')), []);
  const { data, error, reload } = useApi<{ confirmed_by_staff: boolean; demo: boolean }>(code ? `/public/card/${encodeURIComponent(code)}` : null);
  const unknown = code === null || error?.status === 404;
  return (
    <>
      <TopNav />
      <main id="main" tabIndex={-1} className={styles.container}>
        <div className={styles.card}>
          <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke={data ? 'var(--status-adequate)' : 'var(--crimson)'} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="10" />{data ? <path d="m8 12.5 2.700 2.700L16 9.500" /> : unknown ? <path d="m9 9 6 6M15 9l-6 6" /> : <path d="M12 7v5l3 2" />}
          </svg>
          <h1 className={styles.title}>{data ? 'This card is valid' : unknown ? 'Not a current card' : 'Checking the card'}</h1>
          {data && <p className={styles.body}>{data.confirmed_by_staff ? 'It belongs to a registered donor, and blood bank staff have recorded a donation from them.' : 'It belongs to a registered donor. Staff have not met them yet, so check their photo ID.'}{data.demo && ' This is a demonstration card for an invented person.'}</p>}
          {unknown && <p className={styles.body}>The code does not match any donor. The account may have been deleted, or the link may be incomplete.</p>}
          {!unknown && !data && <ServerNotice error={error} waiting={!!code} retry={() => void reload()} />}
          <p className={styles.note}>The donor&apos;s name, blood group and contact details are never shown here.</p>
          <Button variant="outline" href="/">Go to BloodBridge</Button>
        </div>
      </main>
    </>
  );
}
