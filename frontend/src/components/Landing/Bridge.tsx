'use client';

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Overview } from '@/lib/api';
import { canGive, hue } from '@/lib/blood';
import { by, GROUPS, nice, plural, spoken } from '@/lib/format';
import Chip from '../Chip/Chip';
import { BAND, stage } from './stage';
import styles from './Landing.module.css';

const useLayout = typeof window === 'undefined' ? useEffect : useLayoutEffect;
/** 0 the request arrives, 1 the stock is asked, 2 suitable groups light up, 3 donors are counted, 4 the answer. */
const STEPS = [500, 700, 1100, 900], STAY = 6000;

/** Follows a real open request over the bridge, from the donors and the stock that suit it to the hospital. Every figure is the current one. */
export default function Bridge({ data }: { data?: Overview }) {
  const requests = data?.requests ?? [];
  const [index, setIndex] = useState(0);
  const [step, setStep] = useState(4);
  const [held, setHeld] = useState(false); // someone is reading
  const [chosen, setChosen] = useState(false); // someone picked a request, so it stays
  const [near, setNear] = useState(false);
  const pin = useRef<HTMLDivElement>(null), span = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 0, h: 0, x: 0, y: 0, rx: 0, ry: 0 });
  const r = requests[Math.min(index, requests.length - 1)];

  const measure = useCallback(() => {
    const p = pin.current!.getBoundingClientRect(), a = span.current!.getBoundingClientRect();
    const b = { w: p.width, h: p.height, x: a.left - p.left + a.width / 2, y: a.bottom - p.top, rx: a.width / 2 / (1 + BAND / 2), ry: a.height / (1 + BAND / 2) };
    stage.arch = { x: b.x / innerWidth, y: b.y / innerHeight, rx: b.rx / innerWidth, ry: b.ry / innerHeight };
    setBox(b);
  }, []);
  useLayout(() => {
    measure();
    const size = new ResizeObserver(measure); size.observe(pin.current!); size.observe(span.current!);
    return () => size.disconnect();
  }, [measure]);

  // It plays only while it can be seen, and stands still, complete, for people who prefer less motion.
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const watch = new IntersectionObserver(([e]) => { setNear(e.isIntersecting); if (e.isIntersecting) setStep((s) => (s === 4 ? 0 : s)); }, { threshold: 0.4 });
    watch.observe(pin.current!);
    return () => watch.disconnect();
  }, []);
  useEffect(() => {
    if (!near) return;
    if (step < 4) { const t = setTimeout(() => setStep(step + 1), STEPS[step]); return () => clearTimeout(t); }
    if (held || chosen || requests.length < 2) return;
    const t = setTimeout(() => { setIndex((i) => (i + 1) % requests.length); setStep(0); }, STAY);
    return () => clearTimeout(t);
  }, [near, step, held, chosen, requests.length]);

  const units = Object.fromEntries((data?.groups ?? []).map((g) => [g.blood_group, g.units]));
  const fits = r ? GROUPS.filter((g) => canGive(g, r.blood_group) && units[g] > 0) : [];
  const total = fits.reduce((n, g) => n + units[g], 0), lit = fits.join();
  useEffect(() => { if (near) stage.lit = step >= 2 && lit ? (lit.split(',') as typeof fits) : undefined; else stage.lit = undefined; }, [near, step, lit]);
  const donors = !r ? '' : r.donors_ready === null ? 'Fewer than 3 donors' : r.donors_ready === 0 ? 'No donor' : plural(r.donors_ready, 'donor');
  const choose = (i: number) => { setIndex(i); setChosen(true); setStep(near ? 0 : 4); };
  const arc = (k: number) => { const f = 1 + (k - 3.5) * (BAND / 8), rx = box.rx * f, ry = box.ry * f; return `M${box.x - rx} ${box.y}A${rx} ${ry} 0 0 1 ${box.x + rx} ${box.y}`; };

  return (
    <section data-act="bridge" className={styles.act} aria-labelledby="bridge">
      <div ref={pin} className={`${styles.pin} ${styles.bridge}`} data-step={r ? step : undefined} onPointerEnter={() => setHeld(true)} onPointerLeave={() => setHeld(false)}>
        <svg className={styles.still} width={box.w} height={box.h} aria-hidden="true">
          {box.w > 0 && GROUPS.map((g, i) => <path key={g} d={arc(i)} stroke={r && fits.includes(g) ? hue(g) : 'var(--crimson-deep)'} strokeWidth={(Math.min(box.rx, box.ry) * BAND) / 8 * 0.62} data-dim={(r && !fits.includes(g)) || undefined} />)}
        </svg>
        <div ref={span} className={styles.span} aria-hidden="true" />
        <div className={styles.crossing}>
          <h2 id="bridge" data-rise="0">A request looks for its match.</h2>
          {r ? <>
            <div key={r.id} className={styles.need}>
              <span className={styles.needGroup} style={{ color: hue(r.blood_group) }}><span aria-hidden="true">{nice(r.blood_group)}</span><span className="sr">{spoken(r.blood_group)}</span></span>
              <div><strong>{plural(r.units, 'unit')}</strong><p>{r.hospital}</p><small><span data-level={r.urgency}>{r.urgency}</span>, {r.city}, {by(r.needed_by)}</small></div>
            </div>
            <ul className={styles.stones} aria-label="Blood bank stock">
              {GROUPS.map((g) => {
                const ok = fits.includes(g);
                return <li key={g} className={ok ? styles.fit : undefined} style={{ '--i': Math.max(0, fits.indexOf(g)), '--hue': hue(g) } as React.CSSProperties}><span aria-hidden="true">{nice(g)}</span><span className="sr">{spoken(g)}{ok ? ', suitable' : canGive(g, r.blood_group) ? ', suitable but empty' : ', not suitable'}</span><b>{units[g]}</b></li>;
              })}
            </ul>
            <p className={styles.answer}>{total >= r.units ? `${plural(total, 'suitable unit')} in stock. The blood bank can cover this request.` : `Only ${plural(total, 'suitable unit')} in stock. This request needs donors.`}</p>
            {requests.length > 1 && <div className={styles.picks} role="group" aria-label="Choose a request">{requests.map((q, i) => <Chip key={q.id} mono selected={q.id === r.id} onClick={() => choose(i)}>{nice(q.blood_group)}<span className="sr">, {plural(q.units, 'unit')} for {q.hospital}</span></Chip>)}</div>}
          </> : <p className={styles.answer}>{data ? 'No hospital is waiting for blood right now. When one asks, its request crosses here.' : 'Looking for open requests'}</p>}
        </div>
        {r && <>
          <div className={`${styles.foot} ${styles.donorSide}`}><span>Donor side</span><strong>{donors}</strong><small>with a suitable group, rested and ready</small></div>
          <div className={`${styles.foot} ${styles.hospitalSide}`}><span>Hospital side</span><strong>{r.city}</strong><small>sees a name and number only when a donor offers</small></div>
        </>}
      </div>
    </section>
  );
}
