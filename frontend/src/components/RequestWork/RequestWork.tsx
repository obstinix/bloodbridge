'use client';

import React, { useState } from 'react';
import { api, type Group, type StaffRequest } from '@/lib/api';
import { ago, by, nice, plural, spoken } from '@/lib/format';
import { useAction } from '@/lib/useAction';
import BloodTypeBadge from '../BloodTypeBadge/BloodTypeBadge';
import Button from '../Button/Button';
import styles from './RequestWork.module.css';

/** One open request for blood bank staff: who asked, who offered, and which units to send. */
export default function RequestWork({ request: r, done }: { request: StaffRequest; done: () => Promise<void> }) {
  // The server lists the patient's own group first and O- last, so filling in that order spares the scarce ones.
  const [use, setUse] = useState<Partial<Record<Group, number>>>(() => {
    let left = r.units;
    return Object.fromEntries(r.stock.map((s) => { const n = Math.min(left, s.units); left -= n; return [s.blood_group, n]; }));
  });
  const { busy, error, run } = useAction();
  const chosen = Object.values(use).reduce((a, b) => a + b, 0), held = r.stock.reduce((n, s) => n + s.units, 0);
  return (
    <article className={styles.card} data-level={r.urgency}>
      <header className={styles.top}><BloodTypeBadge type={r.blood_group} /><h3>{plural(r.units, 'unit')} for {r.hospital}</h3><span className={styles.level}>{r.urgency}</span></header>
      <p className={styles.meta}>{r.city}, {by(r.needed_by)}. Sent {ago(r.created_at)}. {plural(r.donors_ready ?? 0, 'suitable donor')} ready to give.</p>
      {(r.contact || r.notes) && <p className={styles.note}>{r.contact && <>Contact: {r.contact}. </>}{r.notes}</p>}
      {r.offers.length > 0 && <ul className={styles.offers} aria-label="Offers">{r.offers.map((o) => <li key={o.phone}><BloodTypeBadge type={o.blood_group} size="sm" />{o.name}, {o.city} <a href={`tel:${o.phone}`}>{o.phone}</a></li>)}</ul>}
      <div className={styles.issue}>
        {r.stock.map((s) => <label key={s.blood_group}><span aria-hidden="true">{nice(s.blood_group)}</span><span className="sr">Units of {spoken(s.blood_group)} to issue</span><input type="number" min={0} max={s.units} value={use[s.blood_group] ?? 0} onChange={(e) => setUse({ ...use, [s.blood_group]: Math.max(0, Math.trunc(Number(e.target.value) || 0)) })} /><small>of {s.units}</small></label>)}
        <div className={styles.send}><Button size="sm" loading={busy} disabled={chosen !== r.units} onClick={() => void run(async () => { await api('POST', `/requests/${r.id}/fulfil`, { use }); await done(); })}>Issue {plural(r.units, 'Unit')}</Button>
          {chosen !== r.units && <small>{held < r.units ? `Only ${held} suitable in stock` : `${chosen} of ${r.units} chosen`}</small>}</div>
      </div>
      {error && <p role="alert" className={styles.error}>{error.message}</p>}
    </article>
  );
}
