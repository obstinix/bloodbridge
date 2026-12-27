'use client';

import { useEffect, useState } from 'react';
import type { ApiError } from '@/lib/api';
import Button from '../Button/Button';
import styles from './Notice.module.css';

/** Says when the server is starting or cannot be reached. Shows nothing while all is well. */
export default function ServerNotice({ error, waiting, retry, stale = false }: { error?: ApiError; waiting: boolean; retry: () => void; stale?: boolean }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!waiting || error) return setSlow(false);
    const timer = setTimeout(() => setSlow(true), 2500);
    return () => clearTimeout(timer);
  }, [waiting, error]);
  if (error) return (
    <div className={styles.notice} role="alert">
      <div><strong>{stale ? 'These figures may be out of date' : 'The blood bank is not answering'}</strong><p>{error.message}</p></div>
      <Button variant="outline" size="sm" onClick={retry}>Try again</Button>
    </div>
  );
  return <div role="status">{slow && <div className={`${styles.notice} ${styles.waking}`}><div><strong>Waking the server</strong><p>It sleeps when nobody is using it. This can take a few seconds.</p></div><span className={styles.pulse} aria-hidden="true" /></div>}</div>;
}
