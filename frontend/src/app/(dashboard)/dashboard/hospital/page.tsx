'use client';

import React, { useState } from 'react';
import BloodInventoryGrid from '@/components/BloodInventoryGrid/BloodInventoryGrid';
import BloodTypeBadge from '@/components/BloodTypeBadge/BloodTypeBadge';
import Button from '@/components/Button/Button';
import Confirm from '@/components/Confirm/Confirm';
import Count from '@/components/Count/Count';
import DataTable from '@/components/DataTable/DataTable';
import ServerNotice from '@/components/Notice/Notice';
import RequestForm, { blank, type Draft } from '@/components/RequestForm/RequestForm';
import StatsCard from '@/components/StatsCard/StatsCard';
import { api, useApi, type Match, type StaffRequest } from '@/lib/api';
import { ago, by, nice, plural } from '@/lib/format';
import { useOverview, useSession } from '@/lib/session';
import { useAction } from '@/lib/useAction';
import styles from './hospital.module.css';

const TONE = { critical: 'var(--crimson-text)', urgent: 'var(--status-low)', routine: 'var(--status-adequate)' };
const hours = (r: StaffRequest) => (new Date(r.closed_at!).getTime() - new Date(r.created_at).getTime()) / 3_600_000;

/** Where suitable donors live, and who has offered. Names appear only for donors who offered. */
function Donors({ request }: { request: StaffRequest }) {
  const { data, error, reload } = useApi<Match[]>(`/requests/${request.id}/matches`);
  return (
    <article className={styles.donors}>
      <header><BloodTypeBadge type={request.blood_group} /><h3>{plural(request.units, 'unit')}, {by(request.needed_by)}</h3></header>
      {request.offers.length > 0 ? <ul className={styles.offers}>{request.offers.map((o) => <li key={o.phone}><BloodTypeBadge type={o.blood_group} size="sm" /><span><strong>{o.name}</strong><small>{o.city}</small></span><a href={`tel:${o.phone}`}>{o.phone}</a></li>)}</ul> : <p>No donor has offered yet. Names and numbers appear here when they do.</p>}
      {!data && error && <ServerNotice error={error} waiting={false} retry={() => void reload()} />}
      {data && <p>{data.length ? `Ready to give, nearest first: ${data.slice(0, 4).map((m) => `${m.donors} in ${m.city}${m.distance_km ? ` (${m.distance_km} km)` : ''}`).join(', ')}${data.length > 4 ? `, and ${data.slice(4).reduce((n, m) => n + m.donors, 0)} in ${data.length - 4} more cities` : ''}.` : 'No suitable donor is ready right now.'}</p>}
    </article>
  );
}

export default function HospitalDashboard() {
  const me = useSession().me!;
  const stock = useOverview();
  const { data, error, reload } = useApi<StaffRequest[]>('/requests');
  const [draft, setDraft] = useState<Draft>(blank);
  const [sent, setSent] = useState('');
  const action = useAction();
  const open = data?.filter((r) => r.status === 'open');
  const recent = data?.filter((r) => r.status === 'fulfilled' && r.closed_at && Date.now() - new Date(r.closed_at).getTime() < 30 * 86_400_000);
  const average = recent?.length ? recent.reduce((n, r) => n + hours(r), 0) / recent.length : undefined;
  const send = () => void action.run(async () => { await api('POST', '/requests', draft); setSent(`Request sent for ${plural(draft.units, 'unit')} of ${nice(draft.blood_group!)}.`); setDraft(blank()); await Promise.all([reload(), stock.reload()]); });

  const columns = [
    { key: 'blood_group' as const, header: 'Group', render: (v: StaffRequest['blood_group']) => <BloodTypeBadge type={v} size="sm" /> },
    { key: 'units' as const, header: 'Units', sortable: true },
    { key: 'urgency' as const, header: 'Urgency', render: (v: keyof typeof TONE) => <span style={{ color: TONE[v], fontWeight: 700, textTransform: 'uppercase', fontSize: 'var(--text-caption)' }}>{v}</span> },
    { key: 'created_at' as const, header: 'Sent', sortable: true, render: (v: string) => <span style={{ whiteSpace: 'nowrap' }}>{ago(v)}</span> },
    { key: 'status' as const, header: 'Status', render: (v: string, r: StaffRequest) => (v === 'open' ? (r.offers.length ? plural(r.offers.length, 'offer') : 'Waiting') : v === 'fulfilled' ? <span style={{ color: 'var(--status-adequate)', whiteSpace: 'nowrap' }}>Issued {ago(r.closed_at!)}</span> : 'Cancelled') },
    { key: 'donors_ready' as const, header: 'Donors Ready', render: (v: number | null) => v ?? <span aria-label="Closed">—</span> },
    { key: 'actions' as const, header: 'Actions', render: (_: unknown, r: StaffRequest) => (r.status === 'open' ? <Confirm label="Cancel" ask="Cancel this request?" yes="Yes, cancel" variant="ghost" act={async () => { await api('POST', `/requests/${r.id}/cancel`); await Promise.all([reload(), stock.reload()]); }} /> : <span className={styles.closed}>Closed</span>) },
  ];

  return (
    <div>
      <div className={styles.header}><h1 className={styles.title}>{me.name}</h1><p className={styles.subtitle}>Ask for blood, follow each request, and reach donors who offered to help.</p></div>
      {!me.verified && <p className={styles.waiting} role="status"><strong>An administrator is checking your hospital.</strong> You can ask for blood once it is confirmed. This page will show it.</p>}
      <ServerNotice error={error} waiting={!data} stale={!!data} retry={() => void reload()} />
      <div className={styles.statsGrid}>
        <StatsCard value={<Count value={open?.length} duration={800} />} label="Open Requests" status={open?.length ? 'critical' : 'adequate'} />
        <StatsCard value={<Count value={recent?.length} duration={800} />} label="Fulfilled in 30 Days" />
        <StatsCard value={!data ? '—' : average === undefined ? 'None yet' : `${average.toFixed(average < 10 ? 1 : 0)} h`} label="Average Time to Fulfil" />
        <StatsCard value={<Count value={open?.reduce((n, r) => n + r.offers.length, 0)} duration={800} />} label="Donors Who Offered" status="adequate" />
      </div>
      <section className={styles.inventorySection} aria-labelledby="stock"><h2 id="stock" className={styles.sectionTitle}>Blood Bank Stock</h2>
        <BloodInventoryGrid inventory={stock.data?.groups.map((g) => ({ bloodType: g.blood_group, units: g.units, maxCapacity: g.target, lastUpdated: g.changed_at ? ago(g.changed_at) : 'no movement yet' }))} /></section>
      <div className={styles.rowSplit}>
        <section className={styles.formContainer} aria-labelledby="ask">
          <h2 id="ask" className={styles.sectionTitle}>Request Blood</h2>
          <RequestForm draft={draft} change={(d) => { setSent(''); setDraft((old) => ({ ...old, ...d })); }} send={send} busy={action.busy} error={action.error} disabled={!me.verified} />
          <p role="status" className={styles.sent}>{sent && `✓ ${sent}`}</p>
        </section>
        <div className={styles.side}>
          <section className={styles.tableContainer} aria-labelledby="requests"><h2 id="requests" className={styles.sectionTitle}>Your Requests</h2>
            <DataTable data={[...(open ?? []), ...(data ?? []).filter((r) => r.status !== 'open').sort((a, b) => b.closed_at!.localeCompare(a.closed_at!))]} columns={columns} loading={!data && !error} rowsPerPage={8} emptyTitle="No requests yet" emptyMessage={me.verified ? 'Use the form to ask for blood.' : 'You can send one once your hospital is confirmed.'} /></section>
          {!!open?.length && <section aria-labelledby="donors" className={styles.donorSection}><h2 id="donors" className={styles.sectionTitle}>Donors for Open Requests</h2>{open.map((r) => <Donors key={r.id} request={r} />)}</section>}
        </div>
      </div>
      <p className={styles.subtitle}>For more room and a preview, use <Button variant="ghost" size="sm" href="/dashboard/hospital/submit-request">Submit Request</Button></p>
    </div>
  );
}
