'use client';

import React, { useEffect, useRef, useState } from 'react';
import BloodTypeBadge from '@/components/BloodTypeBadge/BloodTypeBadge';
import Button from '@/components/Button/Button';
import Runway, { type Alert } from '@/components/graphs/Runway';
import ServerNotice from '@/components/Notice/Notice';
import { api, useApi, type Centres, type Group } from '@/lib/api';
import { givers } from '@/lib/blood';
import { ago, nice, plural } from '@/lib/format';
import { useAction } from '@/lib/useAction';
import styles from './alerts.module.css';

interface Reminder { id: number; blood_group: Group; note: string; created_at: string }

function Campaign({ alert, close }: { alert: Alert; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { data } = useApi<Centres>('/public/centres');
  const [text, setText] = useState<string>();
  const [copied, setCopied] = useState('');
  useEffect(() => { dialog.current?.showModal(); }, []);
  useEffect(() => {
    if (data && text === undefined) setText(`Subject: ${nice(alert.blood_group)} blood is needed\n\nThe blood bank holds ${plural(alert.units, 'unit')} of ${nice(alert.blood_group)}, against the ${alert.target} it aims for.\nDonors with ${givers(alert.blood_group).map(nice).join(', ')} can help patients of this group.\n\n${data.centres.length ? `Where to give:\n${data.centres.map((c) => `- ${c.name}, ${c.city}`).join('\n')}\n\n` : ''}Book a visit: ${location.origin}${process.env.NEXT_PUBLIC_BASE_PATH}/dashboard/donor/schedule/`);
  }, [data, text, alert]);
  const copy = async () => { try { await navigator.clipboard.writeText(text ?? ''); setCopied('Copied. Send it from your own email or messages.'); } catch { setCopied('Copying was blocked. Select the text and copy it yourself.'); } };
  return (
    <dialog ref={dialog} className={`${styles.modal} ${styles.dialog}`} onClose={close} aria-labelledby="campaign">
      <h2 id="campaign" className={styles.modalTitle}>Appeal for {nice(alert.blood_group)}</h2>
      <p className={styles.subtitle}>BloodBridge does not send messages. Edit this text, then copy it.</p>
      <textarea aria-label="Appeal text" className={styles.textarea} value={text ?? ''} onChange={(e) => setText(e.target.value)} />
      <p role="status" className={styles.subtitle}>{copied}</p>
      <div className={styles.modalActions}><Button variant="outline" onClick={() => dialog.current?.close()}>Close</Button><Button disabled={!text} onClick={() => void copy()}>Copy text</Button></div>
    </dialog>
  );
}

export default function AlertsPage() {
  const { data, error, reload } = useApi<Alert[]>('/admin/alerts');
  const reminders = useApi<Reminder[]>('/admin/reminders');
  const [appeal, setAppeal] = useState<Alert>();
  const { busy, error: failed, run } = useAction();
  const title = (a: Alert) => (a.level === 'critical' ? 'Critical now' : a.days_to_critical !== null ? `Critical in about ${plural(a.days_to_critical, 'day')}` : 'Low');
  const remind = (a: Alert) => void run(async () => { await api('POST', '/admin/reminders', { blood_group: a.blood_group, note: `Check the stock. It was ${plural(a.units, 'unit')}, with ${a.per_week} leaving each week.` }); await reminders.reload(); });
  const resolve = (r: Reminder) => void run(async () => { await api('DELETE', `/admin/reminders/${r.id}`); await reminders.reload(); });

  return (
    <div className={styles.container}>
      <div className={styles.header}><h1 className={styles.title}>Shortage alerts</h1><p className={styles.subtitle}>Groups that are short now, or will be within two weeks if blood keeps leaving at the average of the last four weeks and none comes in. It is a warning, not a prediction.</p></div>
      <ServerNotice error={error} waiting={!data} stale={!!data} retry={() => void reload()} />
      {failed && <p role="alert" className={styles.problem}>{failed.message}</p>}
      <div className={`${styles.alertsGrid} stagger`}>
        {data?.map((a) => {
          const bad = a.level === 'critical', tone = bad ? 'var(--status-critical)' : 'var(--status-low)';
          return (
            <article key={a.blood_group} className={`${styles.alertCard} reveal`} style={{ borderLeft: `3px solid ${tone}` }}>
              <div className={styles.cardHeader}><BloodTypeBadge type={a.blood_group} /><h2 className={`${styles.severity} ${bad ? styles.critical : styles.warning}`}>{title(a)}</h2></div>
              <div className={styles.cardBody}>
                <dl className={styles.metrics}><dt className={styles.metricLabel}>In stock</dt><dd className={styles.metricValue}>{a.units} of {a.target}</dd><dt className={styles.metricLabel}>Leaving each week</dt><dd className={styles.metricValue}>{a.per_week}</dd><dt className={styles.metricLabel}>Donors ready to help</dt><dd className={styles.metricValue}>{a.donors_ready}{a.same_group_ready ? `, ${a.same_group_ready} of this group` : ''}</dd></dl>
              </div>
              <Runway alert={a} />
              <div className={styles.cardActions}><Button size="sm" onClick={() => setAppeal(a)}>Write an appeal</Button><Button variant="outline" size="sm" disabled={busy} onClick={() => remind(a)}>Add reminder</Button></div>
            </article>
          );
        })}
      </div>
      {data?.length === 0 && <p className={styles.clear}>No group is short, and none should be in the next two weeks.</p>}
      <section className={styles.remindersSection} aria-labelledby="reminders">
        <h2 id="reminders" className={styles.remindersTitle}>Reminders</h2>
        {reminders.data?.length === 0 && <p className={styles.subtitle}>Nothing to follow up. Every administrator sees the same list.</p>}
        <div className={styles.reminderTimeline}>{reminders.data?.map((r) => <div key={r.id} className={styles.reminderItem}><div className={styles.reminderDot} style={{ backgroundColor: 'var(--status-low)' }} /><div className={styles.reminderContent}><span className={styles.reminderText}><strong>{nice(r.blood_group)}</strong> {r.note}</span><span className={styles.reminderMeta}>Added {ago(r.created_at)}</span></div><Button variant="link" disabled={busy} onClick={() => resolve(r)} aria-label={`Mark the ${nice(r.blood_group)} reminder as done`}>Done</Button></div>)}</div>
      </section>
      {appeal && <Campaign alert={appeal} close={() => setAppeal(undefined)} />}
    </div>
  );
}
