'use client';

import React, { useEffect, useId, useRef } from 'react';
import type { ApiError } from '@/lib/api';
import styles from './Field.module.css';

type Props = { id: string; className: string; 'aria-describedby'?: string; 'aria-invalid'?: true };

export default function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string; children: (props: Props) => React.ReactNode }) {
  const id = useId();
  return (
    <div className={styles.field}>
      <label className={styles.label} htmlFor={id}>{label}</label>
      {children({ id, className: styles.input, 'aria-describedby': error || hint ? `${id}-note` : undefined, 'aria-invalid': error ? true : undefined })}
      {(error || hint) && <p id={`${id}-note`} className={error ? styles.error : styles.hint}>{error || hint}</p>}
    </div>
  );
}

/** A form that hands over its values and moves to the first field the server marked. */
export function Form({ submit, error, className, children }: { submit: (values: Record<string, string>) => void; error?: ApiError; className?: string; children: React.ReactNode }) {
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => { if (error) ref.current?.querySelector<HTMLElement>('[aria-invalid]')?.focus(); }, [error]);
  return (
    <form ref={ref} className={className} noValidate onSubmit={(e) => { e.preventDefault(); submit(Object.fromEntries([...new FormData(e.currentTarget)].map(([k, v]) => [k, String(v)]))); }}>
      {children}
    </form>
  );
}
