'use client';

import React, { useState } from 'react';
import DonorsByMonth from '@/components/graphs/DonorsByMonth';
import Pulse, { type Forecast } from '@/components/graphs/Pulse';
import Tide from '@/components/graphs/Tide';
import UrgencyRing from '@/components/graphs/Urgency';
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

export default function AnalyticsPage() {
  const [days, setDays] = useState(30);
  const { data, error, reload } = useApi<Analytics>(`/admin/analytics?days=${days}`);
  const change = data?.requests_before ? Math.round((100 * (data.requests - data.requests_before)) / data.requests_before) : undefined;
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
      <section className={styles.chartSection} aria-labelledby="ahead"><h2 id="ahead" className={styles.sectionTitle}>Demand Forecast (Next 2 Weeks)</h2><Pulse data={data?.forecast} /></section>
      <div className={styles.rowSplit}>
        <section className={styles.gridCard} aria-labelledby="units"><h2 id="units" className={styles.gridCardTitle}>Units in and out by blood group</h2>
          {data && <Tide groups={data.groups} />}</section>
        <section className={styles.gridCard} aria-labelledby="donors"><h2 id="donors" className={styles.gridCardTitle}>Registered donors by month</h2>
          {data && <DonorsByMonth months={data.donors} />}</section>
      </div>
      <div className={styles.rowSplit}>
        <section className={styles.gridCard} aria-labelledby="urgency"><h2 id="urgency" className={styles.gridCardTitle}>Requests by urgency</h2>
          {data && <UrgencyRing counts={data.urgency} />}</section>
        <section className={styles.gridCard} aria-labelledby="cities"><h2 id="cities" className={styles.gridCardTitle}>Demand by city</h2><p className={styles.subtitle}>Units asked for in this period. The bar compares each city with the busiest one.</p>
          <ul className={styles.cities}>{data?.cities.map((c) => <li key={c.city}><div><strong>{c.city}</strong><span>{plural(c.units, 'unit')}, {plural(c.requests, 'request')}{c.open ? `, ${c.open} open` : ''}</span></div><div className={styles.bar}><i style={{ width: `${(100 * c.units) / busiest}%` }} /></div></li>)}</ul>
          {data?.cities.length === 0 && <p className={styles.subtitle}>No requests in this period.</p>}</section>
      </div>
    </div>
  );
}
