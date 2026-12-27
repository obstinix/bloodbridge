'use client';

import React, { useState } from 'react';
import { useAction } from '@/lib/useAction';
import Button from '../Button/Button';
import styles from './Confirm.module.css';

/** A button for things that cannot be undone, or that others will notice: it asks once more, and shows what went wrong. */
export default function Confirm({ label, ask, yes, act, variant = 'outline', disabled, fullWidth }: { label: string; ask: string; yes: string; act: () => Promise<void>; variant?: 'primary' | 'outline' | 'danger' | 'ghost' | 'secondary'; disabled?: boolean; fullWidth?: boolean }) {
  const [asking, setAsking] = useState(false);
  const { busy, error, run } = useAction();
  if (!asking) return <Button variant={variant} size="sm" disabled={disabled} fullWidth={fullWidth} onClick={() => setAsking(true)}>{label}</Button>;
  return (
    <span className={styles.ask} role="group" aria-label={ask}>
      <span>{ask}</span>
      <Button size="sm" variant="danger" loading={busy} autoFocus onClick={() => void run(async () => { await act(); setAsking(false); })}>{yes}</Button>
      <Button size="sm" variant="ghost" onClick={() => setAsking(false)}>Keep</Button>
      {error && <span className={styles.error} role="alert">{error.message}</span>}
    </span>
  );
}
