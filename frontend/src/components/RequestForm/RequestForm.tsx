'use client';

import React from 'react';
import type { ApiError, Group, Urgency } from '@/lib/api';
import { GROUPS, isoDay, nice, spoken } from '@/lib/format';
import Button from '../Button/Button';
import Field, { Form } from '../Field/Field';
import styles from './RequestForm.module.css';

export interface Draft { blood_group?: Group; units: number; urgency: Urgency; needed_by: string; contact: string; notes: string }
export const blank = (): Draft => ({ units: 2, urgency: 'urgent', needed_by: isoDay(1), contact: '', notes: '' });

/** The same request form on the hospital dashboard and on its own page. */
export default function RequestForm({ draft, change, send, busy, error, disabled }: { draft: Draft; change: (d: Partial<Draft>) => void; send: () => void; busy: boolean; error?: ApiError; disabled?: boolean }) {
  const bad = error?.fields ?? {};
  return (
    <Form className={styles.form} error={error} submit={send}>
      <div className={styles.group} role="group" aria-labelledby="rf-group" aria-describedby={bad.blood_group ? 'rf-group-note' : undefined}>
        <span id="rf-group" className={styles.label}>Patient&apos;s Blood Group</span>
        <div className={styles.blood}>{GROUPS.map((g, i) => <button key={g} type="button" aria-label={spoken(g)} aria-pressed={draft.blood_group === g} aria-invalid={(bad.blood_group && i === 0) || undefined} onClick={() => change({ blood_group: g })}>{nice(g)}</button>)}</div>
        {bad.blood_group && <p id="rf-group-note" className={styles.error}>{bad.blood_group}</p>}
      </div>
      <div className={styles.pair}>
        <div className={styles.group} role="group" aria-labelledby="rf-units"><span id="rf-units" className={styles.label}>Units</span>
          <div className={styles.stepper}><button type="button" aria-label="One unit less" disabled={draft.units <= 1} onClick={() => change({ units: draft.units - 1 })}>−</button><output aria-live="polite">{draft.units}</output><button type="button" aria-label="One unit more" disabled={draft.units >= 20} onClick={() => change({ units: draft.units + 1 })}>+</button></div></div>
        <Field label="Needed By" error={bad.needed_by}>{(p) => <input {...p} type="date" min={isoDay()} max={isoDay(30)} value={draft.needed_by} onChange={(e) => change({ needed_by: e.target.value })} />}</Field>
      </div>
      <div className={styles.group} role="group" aria-labelledby="rf-urgency"><span id="rf-urgency" className={styles.label}>Urgency</span>
        <div className={styles.urgency}>{(['routine', 'urgent', 'critical'] as const).map((u) => <button key={u} type="button" aria-pressed={draft.urgency === u} data-level={u} onClick={() => change({ urgency: u })}>{u}</button>)}</div></div>
      <Field label="Contact (optional)" hint="Who the blood bank should ask for. Not shown publicly." error={bad.contact}>{(p) => <input {...p} maxLength={100} value={draft.contact} onChange={(e) => change({ contact: e.target.value })} />}</Field>
      <Field label="Notes (optional)" hint="For blood bank staff only. Do not include a patient's name." error={bad.notes}>{({ className, ...p }) => <textarea {...p} className={`${className} ${styles.notes}`} maxLength={300} value={draft.notes} onChange={(e) => change({ notes: e.target.value })} />}</Field>
      {error && <p role="alert" className={styles.error}>{error.message}</p>}
      <Button type="submit" size="lg" loading={busy} disabled={disabled} fullWidth>Send Request</Button>
    </Form>
  );
}
