'use client';

import React from 'react';
import { Minus, Plus } from 'lucide-react';
import type { ApiError, Group, Urgency } from '@/lib/api';
import { isoDay } from '@/lib/format';
import Button from '../Button/Button';
import { Choices, GroupChips } from '../Chip/Chip';
import Field, { Form } from '../Field/Field';
import IconButton from '../IconButton/IconButton';
import styles from './RequestForm.module.css';

const TONE = { routine: 'var(--status-adequate)', urgent: 'var(--status-low)', critical: 'var(--crimson)' };
export interface Draft { blood_group?: Group; units: number; urgency: Urgency; needed_by: string; contact: string; notes: string }
export const blank = (): Draft => ({ units: 2, urgency: 'urgent', needed_by: isoDay(1), contact: '', notes: '' });

/** The same request form on the hospital dashboard and on its own page. */
export default function RequestForm({ draft, change, send, busy, error, disabled }: { draft: Draft; change: (d: Partial<Draft>) => void; send: () => void; busy: boolean; error?: ApiError; disabled?: boolean }) {
  const bad = error?.fields ?? {};
  return (
    <Form className={styles.form} error={error} submit={send}>
      <div className={styles.group} >
        <span id="rf-group" className={styles.label}>Patient&apos;s Blood Group</span>
        <GroupChips labelledby="rf-group" describedby={bad.blood_group ? 'rf-group-note' : undefined} selected={draft.blood_group} invalid={!!bad.blood_group} onChoose={(g) => change({ blood_group: g })} />
        {bad.blood_group && <p id="rf-group-note" className={styles.error}>{bad.blood_group}</p>}
      </div>
      <div className={styles.pair}>
        <div className={styles.group} role="group" aria-labelledby="rf-units"><span id="rf-units" className={styles.label}>Units</span>
          <div className={styles.stepper}><IconButton label="One unit less" disabled={draft.units <= 1} onClick={() => change({ units: draft.units - 1 })}><Minus size={18} aria-hidden="true" /></IconButton><output aria-live="polite">{draft.units}</output><IconButton label="One unit more" disabled={draft.units >= 20} onClick={() => change({ units: draft.units + 1 })}><Plus size={18} aria-hidden="true" /></IconButton></div></div>
        <Field label="Needed By" error={bad.needed_by}>{(p) => <input {...p} type="date" min={isoDay()} max={isoDay(30)} value={draft.needed_by} onChange={(e) => change({ needed_by: e.target.value })} />}</Field>
      </div>
      <div className={styles.group}><span id="rf-urgency" className={styles.label}>Urgency</span>
        <Choices look="box" labelledby="rf-urgency" options={[['routine', 'Routine'], ['urgent', 'Urgent'], ['critical', 'Critical']]} tones={TONE} value={draft.urgency} onChange={(urgency) => change({ urgency })} /></div>
      <Field label="Contact (optional)" hint="Who the blood bank should ask for. Not shown publicly." error={bad.contact}>{(p) => <input {...p} maxLength={100} value={draft.contact} onChange={(e) => change({ contact: e.target.value })} />}</Field>
      <Field label="Notes (optional)" hint="For blood bank staff only. Do not include a patient's name." error={bad.notes}>{({ className, ...p }) => <textarea {...p} className={`${className} ${styles.notes}`} maxLength={300} value={draft.notes} onChange={(e) => change({ notes: e.target.value })} />}</Field>
      {error && <p role="alert" className={styles.error}>{error.message}</p>}
      <Button type="submit" size="lg" loading={busy} disabled={disabled} fullWidth>Send Request</Button>
    </Form>
  );
}
