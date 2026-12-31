'use client';

import React, { useState } from 'react';
import * as m from 'motion/react-m';
import BloodTypeBadge from '@/components/BloodTypeBadge/BloodTypeBadge';
import Button from '@/components/Button/Button';
import Confirm from '@/components/Confirm/Confirm';
import Count from '@/components/Count/Count';
import DataTable from '@/components/DataTable/DataTable';
import Field, { Form } from '@/components/Field/Field';
import Pulse, { type Forecast } from '@/components/graphs/Pulse';
import ServerNotice from '@/components/Notice/Notice';
import RequestWork from '@/components/RequestWork/RequestWork';
import StatsCard from '@/components/StatsCard/StatsCard';
import { api, useApi, type Group, type RareType, type Role, type StaffRequest } from '@/lib/api';
import { ago, day, GROUPS, isoDay, nice, plural } from '@/lib/format';
import { useOverview } from '@/lib/session';
import { useAction } from '@/lib/useAction';
import styles from './admin.module.css';

interface Admin {
  hospitals: { id: number; name: string; email: string; phone: string; city: string; verified: boolean }[];
  donations: { id: number; date: string; slot: string | null; name: string; phone: string; blood_group: Group; city: string; centre: { name: string } | null }[];
  stock: { blood_group: Group; units: number; issued_per_week: number }[]; donors: number;
  changes: { at: string; blood_group: Group; change: number; reason: string }[];
}
interface Person { id: number; name: string; email: string; role: Role; city: string; blood_group: Group | null; verified: boolean; available: boolean; donations: number; rare_type: RareType | null; rare_confirmed: boolean; registered: string }
interface Event { kind: 'joined' | 'request' | 'issued' | 'donation' | 'stock'; at: string; text: string; blood_group?: Group }

const TABS = [['requests', 'Requests'], ['hospitals', 'Hospitals'], ['visits', 'Visits'], ['stock', 'Stock'], ['people', 'People']] as const;
const KIND = { joined: ['New registration', 'var(--status-surplus)'], request: ['Request', 'var(--status-critical)'], issued: ['Units issued', 'var(--status-low)'], donation: ['Donation', 'var(--status-adequate)'], stock: ['Stock change', 'var(--ink-muted)'] } as const;

function StockTools({ done }: { done: () => Promise<void> }) {
  const move = useAction(), goal = useAction();
  const [note, setNote] = useState('');
  const groups = (p: object) => <select {...p} name="blood_group" defaultValue=""><option value="" disabled>Choose</option>{GROUPS.map((g) => <option key={g} value={g}>{nice(g)}</option>)}</select>;
  return (
    <div className={styles.tools}>
      <Form key={`m${note}`} error={move.error} className={styles.tool} submit={(v) => void move.run(async () => { await api('POST', '/stock', { blood_group: v.blood_group, change: Number(v.change), reason: v.reason }); await done(); setNote(`Stock of ${nice(v.blood_group)} changed by ${v.change}.`); })}>
        <h3>Correct the stock</h3>
        <div className={styles.toolRow}><Field label="Group" error={move.error?.fields.blood_group}>{groups}</Field><Field label="Change" hint="Such as 5 or -2" error={move.error?.fields.change}>{(p) => <input {...p} name="change" type="number" min={-100} max={100} />}</Field></div>
        <Field label="Reason" error={move.error?.fields.reason}>{(p) => <input {...p} name="reason" maxLength={100} placeholder="Expired units removed" />}</Field>
        {move.error && <p role="alert" className={styles.problem}>{move.error.message}</p>}
        <Button type="submit" variant="outline" size="sm" loading={move.busy}>Save change</Button>
      </Form>
      <Form key={`t${note}`} error={goal.error} className={styles.tool} submit={(v) => void goal.run(async () => { await api('POST', '/stock/target', { blood_group: v.blood_group, target: Number(v.target) }); await done(); setNote(`Target for ${nice(v.blood_group)} is now ${v.target}.`); })}>
        <h3>Set a target</h3>
        <div className={styles.toolRow}><Field label="Group" error={goal.error?.fields.blood_group}>{groups}</Field><Field label="Units to hold" error={goal.error?.fields.target}>{(p) => <input {...p} name="target" type="number" min={1} max={1000} />}</Field></div>
        <p className={styles.quiet}>A group is low at 40% of its target and critical at 20%.</p>
        {goal.error && <p role="alert" className={styles.problem}>{goal.error.message}</p>}
        <Button type="submit" variant="outline" size="sm" loading={goal.busy}>Save target</Button>
      </Form>
      <p role="status" className={styles.saved}>{note && `✓ ${note}`}</p>
    </div>
  );
}

export default function AdminDashboard() {
  const overview = useOverview();
  const admin = useApi<Admin>('/admin');
  const requests = useApi<StaffRequest[]>('/requests');
  const people = useApi<Person[]>('/admin/people');
  const activity = useApi<Event[]>('/admin/activity');
  const analytics = useApi<{ forecast: Forecast }>('/admin/analytics?days=30');
  const [tab, setTab] = useState<(typeof TABS)[number][0]>('requests');
  const everything = async () => { await Promise.all([admin.reload(), requests.reload(), people.reload(), activity.reload(), overview.reload()]); };

  const data = admin.data;
  const open = requests.data?.filter((r) => r.status === 'open'), closed = requests.data?.filter((r) => r.status !== 'open');
  const waiting = data?.hospitals.filter((h) => !h.verified);
  const today = data?.donations.filter((d) => d.date <= isoDay());
  const short = overview.data?.groups.filter((g) => g.level === 'critical' || g.level === 'low').sort((a, b) => a.units / a.target - b.units / b.target);
  const error = admin.error ?? requests.error;
  const counts = { requests: open?.length, hospitals: waiting?.length, visits: today?.length, stock: short?.length, people: people.data?.length };

  const hospitalColumns = [
    { key: 'name' as const, header: 'Hospital', sortable: true }, { key: 'city' as const, header: 'City', sortable: true }, { key: 'email' as const, header: 'Email' }, { key: 'phone' as const, header: 'Phone' },
    { key: 'verified' as const, header: 'Status', render: (v: boolean, h: Admin['hospitals'][number]) => (v ? <span style={{ color: 'var(--status-adequate)' }}>Confirmed</span> : <Confirm label="Confirm" ask={`Confirm ${h.name}?`} yes="Confirm" variant="primary" act={async () => { await api('POST', `/hospitals/${h.id}/verify`); await everything(); }} />) },
  ];
  const visitColumns = [
    { key: 'date' as const, header: 'Day', sortable: true, render: (v: string, d: Admin['donations'][number]) => `${v === isoDay() ? 'Today' : day(v)}${d.slot ? `, ${d.slot}` : ''}` },
    { key: 'name' as const, header: 'Donor' }, { key: 'blood_group' as const, header: 'Group', render: (v: Group) => <BloodTypeBadge type={v} size="sm" /> },
    { key: 'centre' as const, header: 'Centre', render: (v: { name: string } | null) => v?.name.replace(' (demo)', '') ?? 'Not chosen' }, { key: 'phone' as const, header: 'Phone' },
    { key: 'actions' as const, header: 'Record', render: (_: unknown, d: Admin['donations'][number]) => (d.date > isoDay() ? <span className={styles.quiet}>On the day</span> : <span className={styles.pair}><Confirm label="Received" ask="Add one unit to the stock?" yes="Yes, received" variant="primary" act={async () => { await api('POST', `/donations/${d.id}/complete`); await everything(); }} /><Confirm label="No show" ask="Cancel this visit?" yes="Yes, cancel" variant="ghost" act={async () => { await api('POST', `/donations/${d.id}/cancel`); await everything(); }} /></span>) },
  ];
  const peopleColumns = [
    { key: 'name' as const, header: 'Name', sortable: true }, { key: 'role' as const, header: 'Role', sortable: true, render: (v: string) => <span style={{ textTransform: 'capitalize' }}>{v}</span> }, { key: 'city' as const, header: 'City', sortable: true },
    { key: 'blood_group' as const, header: 'Group', render: (v: Group | null) => (v ? <BloodTypeBadge type={v} size="sm" /> : <span className={styles.quiet}>None</span>) }, { key: 'donations' as const, header: 'Donations', sortable: true },
    { key: 'actions' as const, header: 'Status', render: (_: unknown, p: Person) => (p.rare_type && !p.rare_confirmed ? <Confirm label={`Confirm ${p.rare_type === 'bombay' ? 'Bombay' : 'Rh-null'}`} ask="Has a laboratory test shown this?" yes="Yes, confirm" variant="primary" act={async () => { await api('POST', `/donors/${p.id}/confirm-rare`); await people.reload(); }} />
      : p.role === 'hospital' ? (p.verified ? 'Confirmed' : 'Waiting') : `${p.verified ? 'Met by staff' : 'Not met yet'}${p.rare_type ? `, ${p.rare_type === 'bombay' ? 'Bombay' : 'Rh-null'}` : ''}${p.available ? '' : ', unavailable'}`) },
  ];
  const closedColumns = [
    { key: 'hospital' as const, header: 'Hospital', sortable: true }, { key: 'blood_group' as const, header: 'Group', render: (v: Group) => <BloodTypeBadge type={v} size="sm" /> }, { key: 'units' as const, header: 'Units', sortable: true },
    { key: 'closed_at' as const, header: 'Closed', sortable: true, render: (v: string) => ago(v) }, { key: 'status' as const, header: 'Result', render: (v: string) => (v === 'fulfilled' ? <span style={{ color: 'var(--status-adequate)' }}>Issued</span> : 'Cancelled') },
  ];
  const changeColumns = [
    { key: 'at' as const, header: 'When', render: (v: string) => ago(v) }, { key: 'blood_group' as const, header: 'Group', render: (v: Group) => <BloodTypeBadge type={v} size="sm" /> },
    { key: 'change' as const, header: 'Change', render: (v: number) => <span style={{ fontFamily: 'var(--font-mono)', color: v > 0 ? 'var(--status-adequate)' : 'var(--status-low)' }}>{v > 0 ? `+${v}` : `−${-v}`}</span> }, { key: 'reason' as const, header: 'Reason' },
  ];

  return (
    <div>
      <div className={styles.header}><h1 className={styles.title}>Blood bank control centre</h1><p className={styles.subtitle}>Issue blood, confirm hospitals, record donations and keep the stock right.</p></div>
      <ServerNotice error={error} waiting={!data || !requests.data} stale={!!data} retry={() => void everything()} />
      <div className={styles.statsGrid}>
        <StatsCard value={<Count value={data?.donors} duration={900} />} label="Donors" status="adequate" />
        <StatsCard value={<Count value={data?.hospitals.length} duration={900} />} label="Hospitals" />
        <StatsCard value={<Count value={open?.length} duration={700} />} label="Open requests" status={open?.length ? 'critical' : 'adequate'} />
        <StatsCard value={<Count value={today?.length} duration={700} />} label="Visits to record" status={today?.length ? 'low' : 'adequate'} />
        <StatsCard value={<Count value={overview.data?.groups.filter((g) => g.level === 'critical').length} duration={700} />} label="Critical groups" status={overview.data?.groups.some((g) => g.level === 'critical') ? 'critical' : 'adequate'} />
        <StatsCard value={<Count value={waiting?.length} duration={700} />} label="Hospitals to confirm" status={waiting?.length ? 'low' : 'adequate'} />
      </div>

      <section className={styles.tabsSection} aria-label="Work">
        <div className={styles.tabHeader} role="tablist" onKeyDown={(e) => {
          const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
          if (!step) return;
          const i = (TABS.findIndex(([k]) => k === tab) + step + TABS.length) % TABS.length;
          setTab(TABS[i][0]); document.getElementById(`tab-${TABS[i][0]}`)?.focus();
        }}>
          {TABS.map(([key, label]) => <button key={key} id={`tab-${key}`} role="tab" aria-selected={tab === key} aria-controls="panel" tabIndex={tab === key ? 0 : -1} onClick={() => setTab(key)} className={styles.tabBtn}>{tab === key && <m.span layoutId="admin-tab" className={styles.tabLine} transition={{ type: 'spring', duration: 0.32, bounce: 0.1 }} aria-hidden="true" />}{label} <span className={styles.tabCount}>({counts[key] ?? '…'})</span></button>)}
        </div>
        <div id="panel" role="tabpanel" aria-labelledby={`tab-${tab}`} className={styles.panelBody}>
          {tab === 'requests' && <>
            <h2 className="sr">Open requests</h2>
            {open?.length === 0 && <p className={styles.quiet}>No hospital is waiting. New requests appear here by themselves.</p>}
            <div className={styles.work}>{open?.map((r) => <RequestWork key={`${r.id}-${r.stock.map((s) => s.units).join()}`} request={r} done={everything} />)}</div>
            {!!closed?.length && <><h2 className={styles.sectionTitle}>Closed requests</h2><DataTable data={[...closed].sort((a, b) => b.closed_at!.localeCompare(a.closed_at!))} columns={closedColumns} rowsPerPage={6} /></>}
          </>}
          {tab === 'hospitals' && <DataTable data={data?.hospitals ?? []} columns={hospitalColumns} loading={!data && !admin.error} emptyTitle="No hospitals yet" emptyMessage="They appear here when they register." />}
          {tab === 'visits' && <DataTable data={data?.donations ?? []} columns={visitColumns} loading={!data && !admin.error} emptyTitle="No visits booked" emptyMessage="Donors book a visit from their dashboard." />}
          {tab === 'stock' && <>
            <h2 className="sr">Stock tools</h2>
            <StockTools done={everything} />
            <h2 className={styles.sectionTitle}>Latest stock changes</h2>
            <DataTable data={data?.changes ?? []} columns={changeColumns} loading={!data && !admin.error} rowsPerPage={8} />
          </>}
          {tab === 'people' && <DataTable data={people.data ?? []} columns={peopleColumns} loading={!people.data && !people.error} />}
        </div>
      </section>

      <div className={styles.rowSplit}>
        <section className={styles.activityPanel} aria-labelledby="activity"><h2 id="activity" className={styles.sectionTitle}>Recent activity</h2>
          <ol className={styles.timeline}>{activity.data?.map((e, i) => <li key={i} className={styles.timelineItem}><div className={styles.timelineMarker} style={{ backgroundColor: KIND[e.kind][1] }} /><div className={styles.timelineHeader}><span>{KIND[e.kind][0]}{e.blood_group && ` ${nice(e.blood_group)}`}</span><span>{ago(e.at)}</span></div><p className={styles.timelineContent}>{e.text}</p></li>)}</ol></section>
        <section className={styles.alertsPanel} aria-labelledby="short"><h2 id="short" className={styles.sectionTitle}>Shortages</h2>
          <div className={styles.alertList}>
            {short?.map((g) => <div key={g.blood_group} className={styles.alertItem} style={g.level === 'low' ? { borderLeftColor: 'var(--status-low)' } : undefined}><div className={styles.alertHeader} style={{ color: g.level === 'low' ? 'var(--status-low)' : 'var(--crimson-text)' }}><span>{nice(g.blood_group)} {g.level}</span><span>{g.changed_at && ago(g.changed_at)}</span></div><p className={styles.alertDesc}>{plural(g.units, 'unit')} against a target of {g.target}{g.requested ? `, with ${g.requested} asked for` : ''}.</p></div>)}
            {short?.length === 0 && <p className={styles.quiet}>Every group is above 40% of its target.</p>}
          </div>
          <Button variant="link" arrow href="/dashboard/admin/alerts">See what is ahead</Button></section>
      </div>
      <section className={styles.forecastSection} aria-labelledby="forecast"><h2 id="forecast" className={styles.sectionTitle}>Demand forecast</h2><Pulse data={analytics.data?.forecast} /></section>
    </div>
  );
}
