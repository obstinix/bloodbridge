'use client';

import React, { useEffect, useRef, useState } from 'react';
import Button from '@/components/Button/Button';
import DataTable from '@/components/DataTable/DataTable';
import ServerNotice from '@/components/Notice/Notice';
import { useApi, type Donation, type Me } from '@/lib/api';
import { day, nice, plural } from '@/lib/format';
import { useSession } from '@/lib/session';
import { useAction } from '@/lib/useAction';
import styles from './history.module.css';

function Certificate({ donation, me, close }: { donation: Donation; me: Me; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const paper = useRef<HTMLDivElement>(null);
  const { busy, error, run } = useAction();
  useEffect(() => { dialog.current?.showModal(); }, []);
  const save = () => void run(async () => {
    const { default: html2canvas } = await import('html2canvas');
    const canvas = await html2canvas(paper.current!, { backgroundColor: '#ffffff', scale: 2 });
    const a = document.createElement('a');
    a.download = `bloodbridge-certificate-${donation.date}.png`; a.href = canvas.toDataURL('image/png'); a.click();
  });
  return (
    <dialog ref={dialog} className={styles.dialog} onClose={close} aria-labelledby="certificate">
      <div ref={paper} className={styles.paper}>
        <span className={styles.paperBrand}><svg width="18" height="18" viewBox="0 0 24 24" fill="#C41E3A" aria-hidden="true"><path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z" /></svg> BloodBridge</span>
        <h2 id="certificate">Thank you, {me.name}</h2>
        <p>The blood bank received one unit of {nice(me.blood_group)} blood from you on <strong>{day(donation.date)}</strong>{donation.centre && ` at ${donation.centre.name}, ${donation.centre.city}`}.</p>
        <p>Each donation can help up to three people.</p>
        <span className={styles.paperId}>Donation record {donation.id}{me.demo && '. A demonstration, not a medical document.'}</span>
      </div>
      <div className={styles.dialogActions}>{error && <p role="alert">The picture could not be made. Try another browser.</p>}<Button size="sm" variant="ghost" onClick={() => dialog.current?.close()}>Close</Button><Button size="sm" loading={busy} onClick={save}>Save as Picture</Button></div>
    </dialog>
  );
}

const COLOR = { completed: 'var(--status-adequate)', scheduled: 'var(--status-low)', cancelled: 'var(--ink-muted)' };
const WORD = { completed: 'Received', scheduled: 'Booked', cancelled: 'Cancelled' };

export default function HistoryPage() {
  const me = useSession().me!;
  const { data, error, reload } = useApi<Donation[]>('/donations');
  const [open, setOpen] = useState<Donation>();
  const given = data?.filter((d) => d.status === 'completed') ?? [];
  const times = given.map((d) => new Date(d.date).getTime());
  const gap = given.length > 1 ? Math.round((Math.max(...times) - Math.min(...times)) / 86_400_000 / (given.length - 1)) : undefined;
  const columns = [
    { key: 'date' as const, header: 'Date', sortable: true, render: (v: string) => <span style={{ whiteSpace: 'nowrap' }}>{day(v)}</span> },
    { key: 'centre' as const, header: 'Location', render: (v: Donation['centre']) => (v ? `${v.name.replace(' (demo)', '')}, ${v.city}` : 'Blood bank') },
    { key: 'status' as const, header: 'Status', sortable: true, render: (v: Donation['status']) => <span style={{ color: COLOR[v], fontWeight: 600 }}>{WORD[v]}</span> },
    { key: 'id' as const, header: 'Document', render: (_: number, d: Donation) => (d.status === 'completed' ? <button className={styles.downloadBtn} onClick={() => setOpen(d)}>Certificate</button> : <span style={{ color: 'var(--ink-muted)' }}>None</span>) },
  ];
  const stats: [string, string, string?][] = [
    ['Donations received', String(given.length)],
    ['Could have helped', `up to ${given.length * 3} people`, 'var(--crimson-text)'],
    ['Average time between', gap ? `${gap} days` : 'After two donations'],
    ['Next donation', me.eligible_from ? `from ${day(me.eligible_from)}` : 'Any day now', me.eligible_from ? 'var(--status-low)' : 'var(--status-adequate)'],
  ];
  return (
    <div className={styles.container}>
      <div className={styles.header}><h1 className={styles.title}>Your Donation History</h1><p className={styles.subtitle}>Every visit you booked and every donation the blood bank recorded, with a certificate for each one received.</p></div>
      <ServerNotice error={error} waiting={!data} stale={!!data} retry={() => void reload()} />
      <div className={styles.layout}>
        <section className={styles.historySection} aria-labelledby="log"><h2 id="log" className={styles.sectionTitle}>{data ? plural(data.length, 'Record') : 'Records'}</h2>
          <DataTable data={data ?? []} columns={columns} loading={!data && !error} emptyTitle="No donations yet" emptyMessage="Your first visit will appear here once you book it." /></section>
        <section className={styles.statsSection} aria-labelledby="sum"><h2 id="sum" className={styles.sectionTitle}>In Total</h2>
          <dl className={styles.statsRow}>{stats.map(([label, value, color]) => <div key={label} className={`${styles.statCard} ${styles.statMeta}`}><dt className={styles.statLabel}>{label}</dt><dd className={styles.statValue} style={{ color }}>{data ? value : '—'}</dd></div>)}</dl></section>
      </div>
      {open && <Certificate donation={open} me={me} close={() => setOpen(undefined)} />}
    </div>
  );
}
