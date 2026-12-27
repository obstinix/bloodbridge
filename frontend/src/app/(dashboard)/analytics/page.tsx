'use client';

import React, { useState } from 'react';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import ForecastChart, { type Forecast } from '@/components/ForecastChart/ForecastChart';
import ServerNotice from '@/components/Notice/Notice';
import StatsCard from '@/components/StatsCard/StatsCard';
import { useApi, type Group, type Urgency } from '@/lib/api';
import { nice, plural } from '@/lib/format';
import styles from './analytics.module.css';

interface Analytics {
  days: number; requests: number; requests_before: number; fulfilled_share: number | null; closed: number; hours_to_fulfil: number | null; most_wanted: Group | null; urgency: Record<Urgency, number>;
  groups: { blood_group: Group; received: number; issued: number }[]; cities: { city: string; requests: number; units: number; open: number }[]; donors: { month: string; donors: number }[]; forecast: Forecast;
}
const RANGES = [[7, 'Last 7 Days'], [30, 'Last 30 Days'], [90, 'Last 90 Days'], [180, 'Last 180 Days']] as const;
const HUE: Record<string, string> = { O: 'var(--crimson-soft)', A: 'var(--blood-a)', B: 'var(--blood-b)', AB: 'var(--blood-ab)' };
const URGENCY = [['critical', 'Critical', 'var(--status-critical)'], ['urgent', 'Urgent', 'var(--status-low)'], ['routine', 'Routine', 'var(--status-adequate)']] as const;
const axis = { stroke: 'var(--ink-subtle)', tickLine: false, axisLine: false, tick: { fontFamily: 'var(--font-mono)', fontSize: 11, fill: 'var(--ink-muted)' } };

function Tip({ active, payload, label }: { active?: boolean; payload?: readonly { name?: string | number; value?: unknown }[]; label?: string | number }) {
  if (!active || !payload?.length) return null;
  return <div className={styles.tip}>{label !== undefined && <div>{label}</div>}{payload.map((p) => <div key={String(p.name)}>{p.name}: <strong>{String(p.value)}</strong></div>)}</div>;
}

export default function AnalyticsPage() {
  const [days, setDays] = useState(30);
  const { data, error, reload } = useApi<Analytics>(`/admin/analytics?days=${days}`);
  const [slice, setSlice] = useState<number>();
  const change = data?.requests_before ? Math.round((100 * (data.requests - data.requests_before)) / data.requests_before) : undefined;
  const bars = data?.groups.map((g) => ({ name: nice(g.blood_group), Issued: g.issued, Received: g.received, fill: HUE[g.blood_group.slice(0, -1)] }));
  const pie = URGENCY.map(([key, name, fill]) => ({ name, value: data?.urgency[key] ?? 0, fill }));
  const months = data?.donors.map((m) => ({ month: new Date(`${m.month}T12:00`).toLocaleDateString('en-IN', { month: 'short' }), Donors: m.donors }));
  const busiest = Math.max(1, ...(data?.cities.map((c) => c.units) ?? []));

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div><h1 className={styles.title}>Demand and Supply</h1><p className={styles.subtitle}>Added up from the blood bank&apos;s own requests and stock movements.</p></div>
        <select aria-label="Period" className={styles.datePicker} value={days} onChange={(e) => setDays(Number(e.target.value))}>{RANGES.map(([d, label]) => <option key={d} value={d}>{label}</option>)}</select>
      </div>
      <ServerNotice error={error} waiting={!data} stale={!!data} retry={() => void reload()} />
      <div className={styles.statsGrid}>
        <StatsCard value={data?.requests ?? '—'} label="Requests" delta={change === undefined ? undefined : `${Math.abs(change)}% on the period before`} deltaPositive={(change ?? 0) >= 0} />
        <StatsCard value={!data ? '—' : data.fulfilled_share === null ? 'None closed' : `${data.fulfilled_share}%`} label="Closed Requests Fulfilled" status="adequate" />
        <StatsCard value={!data ? '—' : data.hours_to_fulfil === null ? 'None yet' : `${data.hours_to_fulfil} h`} label="Average Time to Fulfil" />
        <StatsCard value={data ? (data.most_wanted ? nice(data.most_wanted) : 'None') : '—'} label="Most Requested Group" status="critical" />
      </div>
      <section className={styles.chartSection} aria-labelledby="ahead"><h2 id="ahead" className={styles.sectionTitle}>Demand Forecast (Next 2 Weeks)</h2><ForecastChart data={data?.forecast} /></section>
      <div className={styles.rowSplit}>
        <section className={styles.gridCard} aria-labelledby="units"><h2 id="units" className={styles.gridCardTitle}>Units in and out by blood group</h2>
          <div className={styles.chart} role="img" aria-label={data?.groups.map((g) => `${nice(g.blood_group)}: ${g.issued} issued, ${g.received} received`).join('. ')}>
            {bars && <ResponsiveContainer width="100%" height="100%"><BarChart data={bars} margin={{ top: 10, right: 0, left: -24, bottom: 0 }} barGap={2} accessibilityLayer={false}>
              <CartesianGrid stroke="var(--hairline-mid)" strokeDasharray="4 4" vertical={false} /><XAxis dataKey="name" {...axis} /><YAxis {...axis} allowDecimals={false} /><Tooltip content={<Tip />} cursor={{ fill: 'var(--canvas-high)' }} />
              <Bar dataKey="Issued" radius={[4, 4, 0, 0]} animationDuration={800}>{bars.map((b) => <Cell key={b.name} fill={b.fill} />)}</Bar><Bar dataKey="Received" radius={[4, 4, 0, 0]} animationDuration={800}>{bars.map((b) => <Cell key={b.name} fill={b.fill} fillOpacity={0.35} />)}</Bar>
            </BarChart></ResponsiveContainer>}
          </div>
          <p className={styles.key}><span><i style={{ background: 'var(--ink-body)' }} />Issued (solid)</span><span><i style={{ background: 'var(--ink-body)', opacity: 0.35 }} />Received (faded)</span></p></section>
        <section className={styles.gridCard} aria-labelledby="donors"><h2 id="donors" className={styles.gridCardTitle}>Registered donors by month</h2>
          <div className={styles.chart} role="img" aria-label={months?.map((m) => `${m.month}: ${m.Donors}`).join(', ')}>
            {months && <ResponsiveContainer width="100%" height="100%"><AreaChart data={months} margin={{ top: 10, right: 10, left: -20, bottom: 0 }} accessibilityLayer={false}>
              <defs><linearGradient id="fade" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#27AE60" stopOpacity={0.25} /><stop offset="100%" stopColor="#27AE60" stopOpacity={0.02} /></linearGradient></defs>
              <CartesianGrid stroke="var(--hairline-mid)" strokeDasharray="4 4" vertical={false} /><XAxis dataKey="month" {...axis} /><YAxis {...axis} allowDecimals={false} /><Tooltip content={<Tip />} />
              <Area type="monotone" dataKey="Donors" stroke="var(--status-adequate)" strokeWidth={2} fill="url(#fade)" animationDuration={800} dot={{ r: 3, fill: 'var(--status-adequate)', strokeWidth: 0 }} />
            </AreaChart></ResponsiveContainer>}
          </div></section>
      </div>
      <div className={styles.rowSplit}>
        <section className={styles.gridCard} aria-labelledby="urgency"><h2 id="urgency" className={styles.gridCardTitle}>Requests by urgency</h2>
          <div className={styles.ring} role="img" aria-label={pie.map((p) => `${p.name}: ${p.value}`).join(', ')}>
            {data && (data.requests ? <ResponsiveContainer width="100%" height="100%"><PieChart accessibilityLayer={false}><Pie data={pie} innerRadius="62%" outerRadius="88%" paddingAngle={3} dataKey="value" stroke="none" animationDuration={800} onMouseEnter={(_, i) => setSlice(i)} onMouseLeave={() => setSlice(undefined)}>{pie.map((p) => <Cell key={p.name} fill={p.fill} />)}</Pie></PieChart></ResponsiveContainer> : null)}
            <div className={styles.center}><strong>{slice === undefined ? data?.requests ?? '—' : pie[slice].value}</strong><span>{slice === undefined ? 'requests' : pie[slice].name}</span></div>
          </div>
          <p className={styles.key}>{pie.map((p) => <span key={p.name}><i style={{ background: p.fill }} />{p.name} {p.value}</span>)}</p></section>
        <section className={styles.gridCard} aria-labelledby="cities"><h2 id="cities" className={styles.gridCardTitle}>Demand by city</h2><p className={styles.subtitle}>Units asked for in this period. The bar compares each city with the busiest one.</p>
          <ul className={styles.cities}>{data?.cities.map((c) => <li key={c.city}><div><strong>{c.city}</strong><span>{plural(c.units, 'unit')}, {plural(c.requests, 'request')}{c.open ? `, ${c.open} open` : ''}</span></div><div className={styles.bar}><i style={{ width: `${(100 * c.units) / busiest}%` }} /></div></li>)}</ul>
          {data?.cities.length === 0 && <p className={styles.subtitle}>No requests in this period.</p>}</section>
      </div>
    </div>
  );
}
