'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import BloodTypeBadge from '@/components/BloodTypeBadge/BloodTypeBadge';
import Button from '@/components/Button/Button';
import { Choices, GroupChips } from '@/components/Chip/Chip';
import IconButton from '@/components/IconButton/IconButton';
import IndiaMap, { Marker, type Place } from '@/components/IndiaMap/IndiaMap';
import ServerNotice from '@/components/Notice/Notice';
import SidePanel from '@/components/SidePanel/SidePanel';
import Switch from '@/components/Switch/Switch';
import { useApi, type Group, type Role, type Urgency } from '@/lib/api';
import { GROUPS, plural } from '@/lib/format';
import { useSession } from '@/lib/session';
import styles from './map.module.css';

interface Asked { blood_group: Group; units: number; urgency: Urgency }
interface City { city: string; lat: number; lng: number; centres: string[]; hospitals: { name: string; requests: Asked[] }[] }
interface View { city?: string; groups: Group[]; urgency: 'all' | Urgency; hospitals: boolean; centres: boolean }

const ORDER = ['critical', 'urgent', 'routine'] as const;
const TONE = { all: 'var(--crimson)', critical: 'var(--crimson)', urgent: 'var(--status-low)', routine: 'var(--status-adequate)' };
const WORD = { critical: 'Critical', urgent: 'Urgent', routine: 'Routine', calm: 'Nothing open' };
const START: View = { groups: [], urgency: 'all', hospitals: true, centres: true };
const worst = (requests: Asked[]): Place['level'] => ORDER.find((u) => requests.some((r) => r.urgency === u)) ?? 'calm';
const plain = (name: string) => name.replace(' (demo)', '');

/** The view lives in the address, so it can be sent to someone else. */
function read(): View {
  const q = new URLSearchParams(location.search), hide = q.get('hide')?.split(',') ?? [], urgency = q.get('urgency') as Urgency;
  // A plus sign typed into an address arrives as a space
  const groups = (q.get('group') ?? '').split(',').map((g) => g.trimStart().replace(/\s$/, '+')) as Group[];
  return { city: q.get('city') ?? undefined, groups: GROUPS.filter((g) => groups.includes(g)), urgency: ORDER.includes(urgency) ? urgency : 'all', hospitals: !hide.includes('hospitals'), centres: !hide.includes('centres') };
}
function write(v: View) {
  const hide = [!v.hospitals && 'hospitals', !v.centres && 'centres'].filter(Boolean).join(',');
  const parts = [v.city && `city=${encodeURIComponent(v.city)}`, v.groups.length && `group=${v.groups.map((g) => g.replace('+', '%2B')).join(',')}`, v.urgency !== 'all' && `urgency=${v.urgency}`, hide && `hide=${hide}`].filter(Boolean);
  history.replaceState(history.state, '', parts.length ? `?${parts.join('&')}` : location.pathname);
}

/** What this person can do about it. */
const ACTIONS: Record<Role | 'visitor', (c: City) => { label: string; href: string }[]> = {
  donor: (c) => [{ label: 'Requests you can answer', href: '/dashboard/donor#requests' }, ...(c.centres.length ? [{ label: 'Book a visit', href: '/dashboard/donor/schedule' }] : [])],
  hospital: () => [{ label: 'Ask for blood', href: '/dashboard/hospital/submit-request' }],
  admin: () => [{ label: 'Issue units', href: '/dashboard/admin' }],
  visitor: () => [{ label: 'Become a donor', href: '/register' }, { label: 'Sign in to offer help', href: '/login' }],
};

function Detail({ city, role, arcs, setArcs, others, close }: { city: City; role: Role | 'visitor'; arcs: boolean; setArcs: (on: boolean) => void; others: number; close: () => void }) {
  const [first, second] = ACTIONS[role](city);
  return (
    <section className={`glass ${styles.detail}`} aria-labelledby="city">
      <header><h2 id="city">{city.city}</h2><IconButton label="Close details" onClick={close}><X size={18} aria-hidden="true" /></IconButton></header>
      <div className={styles.detailBody}>
        {city.hospitals.map((h) => (
          <div key={h.name} className={styles.hospital}>
            <h3>{plain(h.name)}</h3>
            {h.requests.length ? <ul>{h.requests.map((r, i) => <li key={i}><BloodTypeBadge type={r.blood_group} size="sm" /><span>{plural(r.units, 'unit')}</span><span data-level={r.urgency}>{WORD[r.urgency]}</span></li>)}</ul> : <p>No open request.</p>}
          </div>
        ))}
        {!city.hospitals.length && <p>No confirmed hospital here.</p>}
        {city.centres.length > 0 && <div className={styles.hospital}><h3>Where to give</h3>{city.centres.map((c) => <p key={c}>{plain(c)}</p>)}</div>}
        {others > 0 && <label className={styles.toggle}><span>Distance to other donation centres</span><Switch checked={arcs} onChange={setArcs} /></label>}
        <div className={styles.actions}><Button size="sm" href={first.href} fullWidth>{first.label}</Button>{second && <Button variant="link" arrow href={second.href}>{second.label}</Button>}</div>
      </div>
    </section>
  );
}

export default function MapPage() {
  const { me } = useSession();
  const { data, error, reload } = useApi<City[]>('/public/map');
  const [view, setView] = useState<View>(START);
  const [over, setOver] = useState<string>();
  const [arcs, setArcs] = useState(false);
  const [wide, setWide] = useState(false); // whether the details lie over the map or below it
  const change = (next: Partial<View>) => setView((old) => { const v = { ...old, ...next }; write(v); return v; });
  const choose = (city?: string) => { if (!city) setArcs(false); change({ city }); };

  useEffect(() => {
    const load = () => setView(read()), fit = () => setWide(innerWidth > 900);
    load(); fit();
    addEventListener('popstate', load); addEventListener('resize', fit);
    return () => { removeEventListener('popstate', load); removeEventListener('resize', fit); };
  }, []);

  const filtering = view.groups.length > 0 || view.urgency !== 'all';
  const cities = useMemo(() => data?.map((c) => ({
    ...c, centres: view.centres ? c.centres : [],
    hospitals: view.hospitals ? c.hospitals.map((h) => ({ ...h, requests: h.requests.filter((r) => (!view.groups.length || view.groups.includes(r.blood_group)) && (view.urgency === 'all' || r.urgency === view.urgency)) })).filter((h) => !filtering || h.requests.length) : [],
  })).filter((c) => c.hospitals.length || (c.centres.length && !filtering)), [data, view, filtering]);
  const places = useMemo<Place[]>(() => (cities ?? []).map((c) => {
    const asked = c.hospitals.flatMap((h) => h.requests), level = worst(asked);
    return { city: c.city, lat: c.lat, lng: c.lng, level, hospitals: c.hospitals.length, centres: c.centres.length,
      label: [c.hospitals.length && plural(c.hospitals.length, 'hospital'), asked.length && `${plural(asked.length, 'open request')}, the most pressing ${level}`, c.centres.length && plural(c.centres.length, 'donation centre')].filter(Boolean).join(', ') };
  }), [cities]);
  const rows = cities?.flatMap((c) => c.hospitals.map((h) => ({ ...h, city: c.city, level: worst(h.requests) }))).sort((a, b) => [...ORDER, 'calm'].indexOf(a.level) - [...ORDER, 'calm'].indexOf(b.level) || a.name.localeCompare(b.name));
  const chosen = cities?.find((c) => c.city === view.city);
  const urgentNow = data?.flatMap((c) => c.hospitals.flatMap((h) => h.requests)).filter((r) => r.urgency === 'critical').length;
  const others = (cities ?? []).filter((c) => c.centres.length && c.city !== view.city).length;

  return (
    <main id="main" tabIndex={-1} className={styles.layout}>
      <SidePanel level={1} title="Hospital map" label="Hospitals and filters">
        <p className={styles.note}>{data ? <>{plural(data.reduce((n, c) => n + c.hospitals.length, 0), 'hospital')} and {plural(data.reduce((n, c) => n + c.centres.length, 0), 'donation centre')}.{!!urgentNow && <strong> {plural(urgentNow, 'critical request')} open.</strong>}</> : 'Finding hospitals'}</p>
        <ServerNotice error={error} waiting={!data} stale={!!data} retry={() => void reload()} />
        <div className={styles.block}>
          <label className={styles.toggle}><span><Marker level="routine" hospitals centres={false} />Hospitals</span><Switch checked={view.hospitals} onChange={(hospitals) => change({ hospitals })} /></label>
          <label className={styles.toggle}><span><Marker level="calm" hospitals={false} centres />Donation centres</span><Switch checked={view.centres} onChange={(centres) => change({ centres })} /></label>
        </div>
        <div className={styles.block}>
          <span id="asked" className={styles.heading}>Blood group asked for</span>
          <GroupChips labelledby="asked" className={styles.groups} selected={view.groups} onChoose={(g) => change({ groups: view.groups.includes(g) ? view.groups.filter((t) => t !== g) : [...view.groups, g] })} />
          <span id="urgency" className={styles.heading}>Urgency</span>
          <Choices look="box" labelledby="urgency" className={styles.urgency} options={[['all', 'All'], ['critical', 'Critical'], ['urgent', 'Urgent'], ['routine', 'Routine']]} tones={TONE} value={view.urgency} onChange={(urgency) => change({ urgency })} />
        </div>
        <ul className={styles.list}>
          {rows?.map((h) => (
            <li key={h.name}>
              <button type="button" aria-pressed={view.city === h.city} data-over={over === h.city || undefined} className={styles.row} onClick={() => choose(view.city === h.city ? undefined : h.city)}
                onPointerEnter={(e) => { if (e.pointerType === 'mouse') setOver(h.city); }} onPointerLeave={() => setOver(undefined)} onFocus={() => setOver(h.city)} onBlur={() => setOver(undefined)}>
                <Marker level={h.level} hospitals centres={false} />
                <span><strong>{h.name}</strong><small>{h.city}, {WORD[h.level].toLowerCase()}</small>
                  {h.requests.length > 0 && <span className={styles.badges}>{h.requests.map((r, i) => <BloodTypeBadge key={i} type={r.blood_group} size="sm" />)}</span>}</span>
              </button>
            </li>
          ))}
        </ul>
        {rows?.length === 0 && <p className={styles.note}>{!view.hospitals ? 'Hospitals are switched off.' : filtering ? 'No hospital matches these filters.' : 'No confirmed hospital yet.'}</p>}
      </SidePanel>
      {chosen && <Detail city={chosen} role={me?.role ?? 'visitor'} arcs={arcs} setArcs={setArcs} others={others} close={() => choose()} />}
      <div className={styles.mapWrapper} data-map-page>
        <div className={styles.stage}><IndiaMap places={places} selected={chosen?.city} onSelect={choose} over={over} onOver={setOver} arcs={arcs && !!chosen} covered={wide && chosen ? 320 : 0} /></div>
        <p className={styles.credit}>Marks show cities, not addresses. Donors are never on this map. Outline: <a href="https://github.com/VictorCazanave/svg-maps">svg-maps</a>, CC BY 4.0</p>
      </div>
    </main>
  );
}
