'use client';

import React, { useState } from 'react';
import TopNav from '@/components/TopNav/TopNav';
import LiveBadge from '@/components/LiveBadge/LiveBadge';
import ServerNotice from '@/components/Notice/Notice';
import BloodTypeBadge from '@/components/BloodTypeBadge/BloodTypeBadge';
import IndiaMap from '@/components/IndiaMap/IndiaMap';
import { useApi, type Group, type Urgency } from '@/lib/api';
import { GROUPS, nice, plural, spoken } from '@/lib/format';
import filter from '@/components/maps/MapFilterPanel.module.css';
import styles from './map.module.css';

interface City { city: string; lat: number; lng: number; centres: string[]; hospitals: { name: string; requests: { blood_group: Group; units: number; urgency: Urgency }[] }[] }
const ORDER = ['critical', 'urgent', 'routine'] as const;
const TONE = { critical: styles.dotCritical, urgent: styles.dotUrgent, routine: styles.dotStandard };

export default function MapPage() {
  const { data, error, updatedAt, reload } = useApi<City[]>('/public/map');
  const [types, setTypes] = useState<Group[]>([]);
  const [urgency, setUrgency] = useState<'all' | Urgency>('all');
  const [selected, setSelected] = useState<string>();
  const filtering = types.length > 0 || urgency !== 'all';

  const wanted = (r: { blood_group: Group; urgency: Urgency }) => (!types.length || types.includes(r.blood_group)) && (urgency === 'all' || r.urgency === urgency);
  const cities = data?.map((c) => ({ ...c, hospitals: c.hospitals.map((h) => ({ ...h, requests: h.requests.filter(wanted) })).filter((h) => !filtering || h.requests.length) })).filter((c) => !filtering || c.hospitals.length);
  const worst = (c: City) => ORDER.find((u) => c.hospitals.some((h) => h.requests.some((r) => r.urgency === u))) ?? 'calm';
  const rows = cities?.flatMap((c) => c.hospitals.map((h) => ({ ...h, city: c.city, level: ORDER.find((u) => h.requests.some((r) => r.urgency === u)) }))).sort((a, b) => ORDER.indexOf(a.level!) - ORDER.indexOf(b.level!) || a.name.localeCompare(b.name));
  const critical = data?.flatMap((c) => c.hospitals).filter((h) => h.requests.some((r) => r.urgency === 'critical')).length;

  return (
    <div className={styles.container}>
      <TopNav />
      <main id="main" tabIndex={-1} className={styles.layout}>
        <div className={styles.sidebar}>
          <div className={styles.sidebarHeader}><h1 className={styles.sidebarTitle}>Hospital Map</h1><LiveBadge source={{ updatedAt, error }} /></div>
          <div className={styles.sidebarStats}>
            <span className={styles.statPill} style={critical ? { color: 'var(--crimson-text)', borderColor: 'var(--status-critical)' } : undefined}>{critical ?? '—'} critical</span>
            <span className={styles.statPill}>{data ? plural(data.reduce((n, c) => n + c.hospitals.length, 0), 'hospital') : '—'}</span>
            <span className={styles.statPill}>{data ? plural(data.reduce((n, c) => n + c.centres.length, 0), 'centre') : '—'}</span>
          </div>
          <ServerNotice error={error} waiting={!data} stale={!!data} retry={() => void reload()} />
          <details className={styles.filters} open>
            <summary>Filter{filtering ? ' (on)' : ''}</summary>
            <div className={filter.section}>
              <span className={filter.sectionLabel}>Blood group asked for</span>
              <div className={filter.typeGrid} role="group" aria-label="Blood group asked for">{GROUPS.map((g) => <button key={g} aria-label={spoken(g)} aria-pressed={types.includes(g)} onClick={() => setTypes(types.includes(g) ? types.filter((t) => t !== g) : [...types, g])} className={`${filter.typeChip} ${types.includes(g) ? filter.activeType : ''}`}>{nice(g)}</button>)}</div>
            </div>
            <div className={filter.section}>
              <span className={filter.sectionLabel}>Urgency</span>
              <div className={filter.typeGrid} role="group" aria-label="Urgency">{(['all', ...ORDER] as const).map((u) => <button key={u} aria-pressed={urgency === u} onClick={() => setUrgency(u)} className={`${filter.typeChip} ${urgency === u ? filter.activeType : ''}`} style={{ textTransform: 'capitalize' }}>{u}</button>)}</div>
            </div>
          </details>
          <div className={styles.pinList}>
            {rows?.map((h) => (
              <button key={h.name} aria-pressed={selected === h.city} onClick={() => setSelected(selected === h.city ? undefined : h.city)} className={`${styles.pinListItem} ${selected === h.city ? styles.pinListItemActive : ''}`}>
                <span className={styles.pinListLeft}>
                  <span className={`${styles.pinUrgencyDot} ${h.level ? TONE[h.level] : styles.dotCalm}`} />
                  <span><span className={styles.pinListName}>{h.name}</span><span className={styles.pinCity}>{h.city}{h.level ? `, ${h.level}` : ', nothing open'}</span>
                    {h.requests.length > 0 && <span className={styles.pinListTypes}>{h.requests.map((r, i) => <BloodTypeBadge key={i} type={r.blood_group} size="sm" />)}</span>}</span>
                </span>
              </button>
            ))}
            {rows?.length === 0 && <p className={styles.none}>{filtering ? 'No hospital matches these filters.' : 'No confirmed hospital yet.'}</p>}
          </div>
        </div>
        <div className={styles.mapWrapper}>
          {cities && <IndiaMap selected={selected} onSelect={setSelected} places={cities.map((c) => ({ city: c.city, lat: c.lat, lng: c.lng, level: worst(c), hospitals: c.hospitals.length, label: [plural(c.hospitals.length, 'hospital'), c.centres.length && plural(c.centres.length, 'donation centre'), worst(c) !== 'calm' && `${worst(c)} request`].filter(Boolean).join(', ') }))} />}
          {selected && <button className={styles.back} onClick={() => setSelected(undefined)}>← Whole country</button>}
          <p className={styles.credit}>Dots mark cities, not addresses. Donors are never on this map. Outline: <a href="https://github.com/VictorCazanave/svg-maps">svg-maps</a>, CC BY 4.0</p>
        </div>
      </main>
    </div>
  );
}
