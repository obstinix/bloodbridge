'use client';

import React, { useEffect, useState } from 'react';
import Button from '@/components/Button/Button';
import RequestCard from '@/components/RequestCard/RequestCard';
import RequestForm, { blank, type Draft } from '@/components/RequestForm/RequestForm';
import { api, useApi, type BloodRequest, type Group, type Match } from '@/lib/api';
import { givers } from '@/lib/blood';
import { by, GROUPS, nice, plural } from '@/lib/format';
import { useOverview, useSession } from '@/lib/session';
import { useAction } from '@/lib/useAction';
import styles from './submit-request.module.css';

const RARE: Record<string, string> = { bombay: 'Bombay (Oh)', rhnull: 'Rh-null' };

export default function SubmitRequestPage() {
  const me = useSession().me!;
  const { data: overview, reload } = useOverview();
  const [draft, setDraft] = useState<Draft>(blank);
  const [sent, setSent] = useState<BloodRequest>();
  const { busy, error, run } = useAction();
  const group = draft.blood_group;
  const matches = useApi<Match[]>(group ? `/matches?group=${encodeURIComponent(group)}` : null);
  useEffect(() => {
    const q = new URLSearchParams(location.search), asked = q.get('group') as Group, rare = RARE[q.get('rare') ?? ''];
    setDraft((d) => ({ ...d, ...(GROUPS.includes(asked) ? { blood_group: asked } : {}), ...(rare ? { notes: `The patient needs ${rare} red cells.` } : {}) }));
  }, []);
  const stock = group && overview ? overview.groups.filter((g) => givers(group).includes(g.blood_group)).reduce((n, g) => n + g.units, 0) : undefined;
  const donors = matches.data?.reduce((n, m) => n + m.donors, 0);

  return (
    <div className={styles.container}>
      <div><h1 className={styles.title}>Submit a Blood Request</h1><p className={styles.subtitle}>The blood bank checks its stock at once, and suitable donors see the request on their dashboards.</p></div>
      {!me.verified && <p className={styles.waiting} role="status">An administrator is checking your hospital. You can send requests once it is confirmed.</p>}
      {sent ? (
        <div className={styles.done} role="status">
          <span className={styles.tick} aria-hidden="true">✓</span>
          <h2>Request Sent</h2>
          <p>{plural(sent.units, 'unit')} of {nice(sent.blood_group)}, {by(sent.needed_by)}. It is now on the open list, and donors who offer will appear on your dashboard.</p>
          <div className={styles.doneId}>Request {sent.id}</div>
          <div className={styles.doneRow}><Button variant="outline" size="sm" onClick={() => { setSent(undefined); setDraft(blank()); }}>Send Another</Button><Button size="sm" href="/dashboard/hospital">Follow It →</Button></div>
        </div>
      ) : (
        <div className={styles.layout}>
          <section className={styles.formSection} aria-labelledby="details"><h2 id="details" className={styles.sectionTitle}>Request Details</h2>
            <RequestForm draft={draft} change={(d) => setDraft((old) => ({ ...old, ...d }))} busy={busy} error={error} disabled={!me.verified} send={() => void run(async () => { setSent(await api<BloodRequest>('POST', '/requests', draft)); void reload(); })} /></section>
          <section className={styles.previewSection} aria-labelledby="preview"><h2 id="preview" className={styles.sectionTitle}>How Donors Will See It</h2>
            {group ? <RequestCard id="preview" bloodType={group} unitsNeeded={draft.units} urgency={draft.urgency} hospital={me.name} location={`${me.city}${draft.needed_by ? `, ${by(draft.needed_by)}` : ''}`} postedAt="just now" /> : <p className={styles.subtitle}>Choose a blood group to see the card.</p>}
            <dl className={styles.previewMeta} aria-live="polite">
              <div className={styles.previewMetaRow}><dt>Suitable units in stock</dt><dd className={stock !== undefined && stock < draft.units ? styles.previewValCritical : styles.previewVal}>{stock ?? '—'}</dd></div>
              <div className={styles.previewMetaRow}><dt>Donors ready to give</dt><dd className={styles.previewVal}>{group ? donors ?? '…' : '—'}</dd></div>
              <div className={styles.previewMetaRow}><dt>Nearest of them</dt><dd className={styles.previewVal}>{matches.data?.[0] ? `${matches.data[0].city}${matches.data[0].distance_km ? `, ${matches.data[0].distance_km} km` : ''}` : '—'}</dd></div>
            </dl>
            {stock !== undefined && <p className={styles.subtitle}>{stock >= draft.units ? 'The stock can cover this. Staff will issue the units.' : 'The stock cannot cover this alone, so donors matter here.'}</p>}
          </section>
        </div>
      )}
    </div>
  );
}
