'use client';

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Overview } from '@/lib/api';
import { canGive } from '@/lib/blood';
import { by, GROUPS, nice, plural, spoken } from '@/lib/format';
import BloodTypeBadge from '../BloodTypeBadge/BloodTypeBadge';
import styles from './MatchTrace.module.css';

/** 0 the request arrives, 1 lines run to the stock, 2 suitable groups light up, 3 the line goes on to donors, 4 the answer. */
const STEPS = [500, 1100, 1300, 1200], STAY = 5200;
const useLayout = typeof window === 'undefined' ? useEffect : useLayoutEffect;

/** A circuit track with cut corners, from one point to another, along the page's reading direction. */
function track(a: [number, number], b: [number, number], down: boolean) {
  const [x1, y1, x2, y2] = down ? [a[1], a[0], b[1], b[0]] : [...a, ...b];
  const mid = (x1 + x2) / 2, rise = y2 - y1, cut = Math.min(10, Math.abs(rise) / 2, Math.abs(x2 - x1) / 4), s = Math.sign(rise);
  const points = [[x1, y1], [mid - cut, y1], [mid, y1 + s * cut], [mid, y2 - s * cut], [mid + cut, y2], [x2, y2]];
  return 'M' + points.map(([x, y]) => (down ? `${y.toFixed(1)} ${x.toFixed(1)}` : `${x.toFixed(1)} ${y.toFixed(1)}`)).join('L');
}

/** Where something rests inside the stage, whatever animation it is in the middle of. */
function place(e: HTMLElement, stage: HTMLElement) {
  let left = 0, top = 0;
  for (let n: HTMLElement | null = e; n && n !== stage; n = n.offsetParent as HTMLElement | null) { left += n.offsetLeft; top += n.offsetTop; }
  return { left, top, right: left + e.offsetWidth, bottom: top + e.offsetHeight, x: left + e.offsetWidth / 2, y: top + e.offsetHeight / 2 };
}

/** Follows a real open request to the stock and the donors that suit it. Every figure is the current one. */
export default function MatchTrace({ data }: { data: Overview }) {
  const requests = data.requests;
  const [index, setIndex] = useState(0);
  const [step, setStep] = useState(4);
  const [held, setHeld] = useState(false); // someone chose a request, or is reading
  const [near, setNear] = useState(false);
  const box = useRef<HTMLDivElement>(null), from = useRef<HTMLDivElement>(null), to = useRef<HTMLDivElement>(null);
  const cells = useRef<Record<string, HTMLLIElement | null>>({});
  const [lines, setLines] = useState<{ stock: Record<string, string>; donors: Record<string, string> }>({ stock: {}, donors: {} });
  const r = requests[Math.min(index, requests.length - 1)];

  const measure = useCallback(() => {
    if (!box.current || !from.current || !to.current) return;
    const stage = box.current, a = place(from.current, stage), z = place(to.current, stage);
    const down = z.top > a.bottom;
    const edge = (q: ReturnType<typeof place>, end: boolean): [number, number] => (down ? [q.x, end ? q.bottom : q.top] : [end ? q.right : q.left, q.y]);
    const stock: Record<string, string> = {}, donors: Record<string, string> = {};
    for (const g of GROUPS) {
      const cell = cells.current[g];
      if (!cell) continue;
      const c = place(cell, stage);
      stock[g] = track(edge(a, true), edge(c, false), down);
      donors[g] = track(edge(c, true), edge(z, false), down);
    }
    setLines({ stock, donors });
  }, []);
  useLayout(() => {
    measure();
    const size = new ResizeObserver(measure);
    size.observe(box.current!);
    return () => size.disconnect();
  }, [measure, r?.id]);

  // It plays only while it can be seen, and stands still, complete, for people who prefer less motion.
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const watch = new IntersectionObserver(([e]) => { setNear(e.isIntersecting); if (e.isIntersecting) setStep((s) => (s === 4 ? 0 : s)); }, { threshold: 0.35 });
    watch.observe(box.current!);
    return () => watch.disconnect();
  }, []);
  useEffect(() => {
    if (!near) return;
    if (step < 4) { const t = setTimeout(() => setStep(step + 1), STEPS[step]); return () => clearTimeout(t); }
    if (held || requests.length < 2) return;
    const t = setTimeout(() => { setIndex((i) => (i + 1) % requests.length); setStep(0); }, STAY);
    return () => clearTimeout(t);
  }, [near, step, held, requests.length]);

  if (!r) return null;
  const units = Object.fromEntries(data.groups.map((g) => [g.blood_group, g.units]));
  const fits = GROUPS.filter((g) => canGive(g, r.blood_group) && units[g] > 0);
  const total = fits.reduce((n, g) => n + units[g], 0);
  const donors = r.donors_ready === null ? 'Fewer than 3 donors' : r.donors_ready === 0 ? 'No donor' : plural(r.donors_ready, 'donor');
  const choose = (i: number) => { setIndex(i); setHeld(true); setStep(near ? 0 : 4); };

  return (
    <div className={styles.trace} data-step={step} onMouseEnter={() => setHeld(true)} onMouseLeave={() => setHeld(false)}>
      <div ref={box} className={styles.stage}>
        <svg className={styles.lines} aria-hidden="true">
          {GROUPS.map((g) => <path key={g} d={lines.stock[g]} className={styles.bed} />)}
          {fits.map((g) => <path key={g} d={lines.donors[g]} className={styles.bed} />)}
          {fits.map((g, i) => <React.Fragment key={`${r.id}${g}`}>
            <path d={lines.stock[g]} pathLength={1} className={`${styles.live} ${styles.first}`} style={{ '--i': i } as React.CSSProperties} />
            <path d={lines.donors[g]} pathLength={1} className={`${styles.live} ${styles.second}`} style={{ '--i': i } as React.CSSProperties} />
          </React.Fragment>)}
        </svg>
        <div ref={from} key={r.id} className={styles.request} data-level={r.urgency}>
          <span className={styles.tag}>{r.urgency} request</span>
          <div className={styles.need}><BloodTypeBadge type={r.blood_group} /><strong>{plural(r.units, 'unit')}</strong></div>
          <p>{r.hospital}</p><small>{r.city}, {by(r.needed_by)}</small>
        </div>
        <ul className={styles.stock} aria-label="Blood bank stock">
          {GROUPS.map((g) => {
            const ok = fits.includes(g);
            return <li key={g} ref={(e) => { cells.current[g] = e; }} className={ok ? styles.fit : styles.unfit} style={{ '--i': fits.indexOf(g) } as React.CSSProperties}><span aria-hidden="true">{nice(g)}</span><span className="sr">{spoken(g)}{ok ? ', suitable' : canGive(g, r.blood_group) ? ', suitable but empty' : ', not suitable'}</span><b>{units[g]}</b></li>;
          })}
        </ul>
        <div ref={to} className={styles.donors}>
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 2.690l5.660 5.660a8 8 0 1 1-11.310 0z" /></svg>
          <strong>{donors}</strong><small>with a suitable group, rested and ready</small>
        </div>
      </div>
      <p className={styles.answer}>{total >= r.units ? `${plural(total, 'suitable unit')} in stock. The blood bank can cover this request.` : `Only ${plural(total, 'suitable unit')} in stock. This request needs donors.`}</p>
      {requests.length > 1 && <div className={styles.picks} role="group" aria-label="Choose a request">{requests.map((q, i) => <button key={q.id} aria-pressed={q.id === r.id} onClick={() => choose(i)}>{nice(q.blood_group)}<span className="sr">, {plural(q.units, 'unit')} for {q.hospital}</span></button>)}</div>}
    </div>
  );
}
