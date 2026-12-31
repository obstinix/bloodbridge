'use client';

import React, { useEffect, useRef, useState } from 'react';
import type { ApiError, Group, Me, Overview } from '@/lib/api';
import { canGive, givers, hue, receivers } from '@/lib/blood';
import { by, GROUPS, nice, plural, spoken } from '@/lib/format';
import Button from '../Button/Button';
import Chip, { GroupChips } from '../Chip/Chip';
import DonorCard from '../DonorCard/DonorCard';
import { LEVEL } from '../graphs/BloodBags';
import ServerNotice from '../Notice/Notice';
import styles from './Film.module.css';

const and = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
const Named = ({ g, className = '' }: { g: Group; className?: string }) => <span className={className}><span aria-hidden="true">{nice(g)}</span><span className="sr">{spoken(g)}</span></span>;
/** On a phone the picture sinks into haze where the words stand. */
const Haze = ({ from, to }: { from: number; to: number }) => <i className={styles.haze} data-in={from} data-out={to} aria-hidden="true" />;
/** The words of one chapter. In the film they come and go with the clock, and the picture is only for the page without it. */
const Part = ({ n, id, from, to, children, className = '', light = false }: { n: number; id?: string; from: number; to?: number; children: React.ReactNode; className?: string; light?: boolean }) => <div id={id} data-words={n} data-light={light || undefined} data-in={from} data-out={to} className={`${styles.words} ${className}`}>{children}</div>;

export function Inside({ me }: { me?: Me | null }) {
  const respond = me?.role === 'donor' ? '/dashboard/donor#requests' : '/dashboard';
  return (
    <><Haze from={-1} to={0.78} /><Part n={1} from={-1} to={0.72}>
      <h1 id="c1">Every Second Counts.</h1>
      <p className={styles.lead}>Blood reaches people in time only when someone gives it.</p>
      <div className={styles.row}>
        <Button size="lg" magnetic href={me ? respond : '/register'}>{!me ? 'Become a donor' : me.role === 'donor' ? 'See who needs you' : 'Go to your work'}</Button>
        <Button size="lg" magnetic variant="outline" href={me ? '/dashboard' : '/login'}>{me ? 'Open dashboard' : 'Hospital portal'}</Button>
      </div>
      <p className={styles.notice}><strong>This is a demonstration, not a blood bank.</strong> The people, hospitals and figures are invented. In an emergency in India, call <a href="tel:112">112</a>.</p>
    </Part></>
  );
}

const MARKERS = [['A', 'cone', 'var(--mark-a)'], ['B', 'ball', 'var(--mark-b)'], ['RhD', 'ring', 'var(--mark-d)']] as const;
export function OneCell({ group, choose }: { group: Group; choose: (g: Group) => void }) {
  const has = [group.includes('A') && 'A', group.includes('B') && 'B', group.includes('+') && 'RhD'].filter(Boolean) as string[];
  return (
    <><Haze from={1.06} to={1.86} /><Part n={2} from={1.12} to={1.8}>
      <h2 id="c2">Yours carries a signature.</h2>
      <p className={styles.lead}>Choose your blood group. The markers here are larger than life.</p>
      <GroupChips label="Your blood group" className={styles.groups} selected={group} onChoose={choose} />
      <ul className={styles.markers} aria-live="polite" aria-label={`Markers on ${spoken(group)} cells`}>
        {MARKERS.map(([name, shape, colour]) => <li key={name} data-on={has.includes(name) || undefined} style={{ '--c': colour } as React.CSSProperties}><i data-shape={shape} aria-hidden="true" />{name}<span className="sr">{has.includes(name) ? ' is there' : ' is missing'}</span></li>)}
      </ul>
    </Part></>
  );
}

export function Eight({ data, error, reload, group, choose, over, point }: { data?: Overview; error?: ApiError; reload: () => Promise<void>; group: Group; choose: (g: Group) => void; over?: Group; point: (g?: Group) => void }) {
  const at = over ?? group, one = data?.groups.find((g) => g.blood_group === at);
  return (
    <>
      <Haze from={2.2} to={2.9} />
      <Part n={3} id="stock" from={2.26} to={2.86}>
        <h2 id="c3">Eight streams.</h2>
        <p className={styles.lead}>Each is as wide and as full as the blood bank&apos;s stock of that group.</p>
        <ServerNotice error={error} waiting={!data} stale={!!data} retry={() => void reload()} />
        <div className={styles.detail} aria-live="polite" data-figures>
          {one ? <>
            <p className={styles.big} style={{ color: hue(at) }}><Named g={at} /></p>
            <p><strong>{plural(one.units, 'unit')}</strong> of {one.target}. <span data-level={one.level}>{LEVEL[one.level]}</span></p>
            <p>Can go to {receivers(at).length === 8 ? 'all eight groups' : and(receivers(at).map(nice))}.</p>
          </> : <p>{error ? 'Stock levels are not available right now.' : 'Reading stock levels'}</p>}
          <Button variant="link" arrow href="/inventory">See the inventory</Button>
        </div>
      </Part>
      <div className={styles.lanes} data-in={2.26} data-out={2.88} role="group" aria-label="Blood stock">
        <ul>
          {GROUPS.map((g) => { const s = data?.groups.find((x) => x.blood_group === g); return (
            <li key={g} data-lane data-helped={over ? canGive(over, g) : undefined}>
              <button type="button" aria-pressed={g === group} onClick={() => choose(g)} onPointerEnter={(e) => { if (e.pointerType === 'mouse') point(g); }} onPointerLeave={() => point()} onFocus={() => point(g)} onBlur={() => point()}>
                <Named g={g} className={styles.laneName} /><span className={styles.laneUnits}>{s ? <>{s.units}<span className="sr"> {s.units === 1 ? 'unit' : 'units'} of {s.target}, {LEVEL[s.level]}</span></> : '–'}</span>
              </button>
            </li>); })}
        </ul>
      </div>
    </>
  );
}

export function Touch({ touched, touch, restore }: { touched: boolean; touch: () => void; restore: () => void }) {
  return (
    <><Haze from={3.12} to={4.02} /><Part n={4} from={3.2} to={3.98} className={styles.touch}>
      <div aria-live="polite">
        <h2 id="c4" key={String(touched)}>{touched ? 'One touch is enough.' : 'Go on. Touch it.'}</h2>
        {touched && <p className={styles.lead}>Bacteria from the skin are now in the blood. That is why it stays sealed from arm to bag.</p>}
      </div>
      <Button size="lg" variant="outline" onClick={touched ? restore : touch}>{touched ? 'Start again' : 'Touch the blood'}</Button>
    </Part></>
  );
}

export const TESTS = ['HIV', 'Hepatitis B', 'Hepatitis C', 'Syphilis', 'Malaria'];
export function Tests() {
  return (
    <>
      <Part n={5} from={4.2} to={4.98} className={styles.test}>
        <h2 id="c5">And some things no one can see.</h2>
        <p className={styles.lead}>They come with the blood itself. Every unit is tested. In any doubt, it is thrown away.</p>
      </Part>
      <ul className={styles.tests} aria-label="What every donation in India is tested for">{TESTS.map((t, i) => <li key={t} data-test data-in={4.27 + i * 0.075} data-out={4.96}>{t}</li>)}</ul>
    </>
  );
}

export function Bridge({ data, group, index, choose }: { data?: Overview; group: Group; index: number; choose: (i: number) => void }) {
  const all = data?.requests ?? [], r = all[Math.min(index, all.length - 1)], fits = r ? givers(r.blood_group) : [], units = Object.fromEntries((data?.groups ?? []).map((g) => [g.blood_group, g.units])), held = fits.reduce((n, g) => n + (units[g] ?? 0), 0);
  const donors = !r ? '' : r.donors_ready === null ? 'Fewer than 3 donors' : r.donors_ready === 0 ? 'No donor' : plural(r.donors_ready, 'donor');
  return (
    <Part n={6} from={5.16} to={5.72} className={styles.bridge}>
      <div className={styles.side}>{r && <><p className={styles.big}>{and(fits.map(nice))}</p><p>can cross. {donors} rested and ready, {plural(held, 'suitable unit')} in stock.</p></>}</div>
      <div className={styles.middle}>
        <h2 id="c6">A gap only a donor can close.</h2>
        <p className={styles.lead}>{r ? (canGive(group, r.blood_group) ? `Your ${nice(group)} can cross.` : `${nice(group)} cannot cross here. Other groups can.`) : data ? 'No hospital is waiting right now. When one asks, its request stands here.' : 'Looking for open requests'}</p>
        {all.length > 1 && <div className={styles.picks} role="group" aria-label="Choose a request">{all.slice(0, 6).map((q, i) => <Chip key={q.id} selected={q.id === r?.id} onClick={() => choose(i)}>{nice(q.blood_group)}<span className="sr">, {plural(q.units, 'unit')} for {q.hospital}</span></Chip>)}</div>}
      </div>
      <div className={`${styles.side} ${styles.far}`} aria-live="polite" data-figures>{r && <><p className={styles.big} style={{ color: hue(r.blood_group) }}><Named g={r.blood_group} /></p><p><strong>{plural(r.units, 'unit')}</strong> for {r.hospital}, {r.city}. {by(r.needed_by).replace(/^./, (c) => c.toUpperCase())}.</p></>}</div>
    </Part>
  );
}

export function Give({ data, error, me, group }: { data?: Overview; error?: ApiError; me?: Me | null; group: Group }) {
  const t = data?.totals;
  return (
    <>
      <Part n={7} from={6.36} light>
        <h2 id="c7">Someone gave this.</h2>
        <p className={styles.lead}>{t ? <><b>{plural(t.donors, 'donor')}</b> and <b>{plural(t.hospitals, 'hospital')}</b> have joined. <b>{plural(t.donations, 'donation')}</b> came in.</> : error ? 'The totals are not available right now.' : 'Counting what has been given.'}</p>
        <div className={styles.row}>
          <Button size="lg" href={me ? '/dashboard' : '/register'}>{me ? 'Open dashboard' : 'Become a donor'}</Button>
          {!me && <Button size="lg" variant="outline" href="/login">Hospital sign in</Button>}
        </div>
      </Part>
      <div className={styles.card} data-in={6.5}><DonorCard example={group} /></div>
    </>
  );
}

/** The room of the last chapter: daylight, a bag, and blood that rises in it. `level` goes from 0 to 1. */
export function Room({ room }: { room: React.RefObject<HTMLDivElement | null> }) {
  const base = process.env.NEXT_PUBLIC_BASE_PATH ?? '', [near, setNear] = useState(false), here = useRef<HTMLDivElement>(null);
  useEffect(() => { const w = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setNear(true); w.disconnect(); } }, { rootMargin: '150% 0px' }); w.observe(here.current!); const t = setTimeout(() => setNear(true), 6000); return () => { w.disconnect(); clearTimeout(t); }; }, []);
  const pic = (name: string, className?: string) => <picture className={className}><source srcSet={`${base}/film/${name}.avif`} type="image/avif" /><img src={`${base}/film/${name}.webp`} alt="" decoding="async" /></picture>;
  return <div ref={(el) => { room.current = el; here.current = el; }} className={styles.room} aria-hidden="true">{near && <>{pic('room', styles.walls)}<div className={styles.bag}>{pic('bag-empty', styles.empty)}{pic('bag-full', styles.full)}</div></>}<div className={styles.flood} /></div>;
}
