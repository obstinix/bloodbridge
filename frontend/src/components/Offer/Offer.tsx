'use client';

import React, { useState } from 'react';
import { api, type Me, type Opportunity } from '@/lib/api';
import { day } from '@/lib/format';
import { useAction } from '@/lib/useAction';
import Button from '../Button/Button';
import styles from './Offer.module.css';

/** Offering shares a name and number, so it asks once more and can be taken back. */
export default function Offer({ request, me, changed }: { request: Opportunity; me: Me; changed: () => Promise<void> }) {
  const [asking, setAsking] = useState(false);
  const { busy, error, run } = useAction();
  const send = (method: string) => run(async () => { await api(method, `/requests/${request.id}/offer`); await changed(); setAsking(false); });
  const problem = error && <p className={styles.offerError} role="alert">{error.message}</p>;
  if (request.offered) return <div className={styles.offer}><p className={styles.offered}>✓ {request.hospital} can now see your name and number.</p><Button variant="ghost" size="sm" loading={busy} onClick={() => void send('DELETE')}>Withdraw</Button>{problem}</div>;
  if (asking) return <div className={styles.offer}><p>Share your name and number with this hospital?</p><Button size="sm" loading={busy} autoFocus onClick={() => void send('POST')}>Yes, share</Button><Button variant="ghost" size="sm" onClick={() => setAsking(false)}>Not now</Button>{problem}</div>;
  if (me.eligible_from) return <p className={styles.offerNote}>You can offer from {day(me.eligible_from)}</p>;
  if (!me.available) return <p className={styles.offerNote}>You are marked as unavailable in Settings</p>;
  return <Button size="sm" onClick={() => setAsking(true)}>Offer Help</Button>;
}
