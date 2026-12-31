'use client';

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import Link from 'next/link';
import type { ApiError, Group, Overview } from '@/lib/api';
import { canGive, hue, receivers } from '@/lib/blood';
import { GROUPS, nice, plural, spoken } from '@/lib/format';
import Button from '../Button/Button';
import ServerNotice from '../Notice/Notice';
import { LEVEL, share } from '../graphs/BloodBags';
import { source, stage } from './stage';
import styles from './Landing.module.css';

const useLayout = typeof window === 'undefined' ? useEffect : useLayoutEffect;

/** One stream, from the source to the end of its line, in pixels. The scene bends its own in the same way. */
export const stream = (i: number, w: number, h: number, to: { x: number; y: number }) => {
  const from = source(w), sx = from.x * w + (i - 3.5) * Math.min(9, w * 0.006), sy = from.y * h, ex = to.x * w, ey = to.y * h;
  return `M${sx} ${sy}C${sx} ${sy + (ey - sy) * 0.72} ${ex + (sx - ex) * 0.62} ${ey} ${ex} ${ey}`;
};

/** The eight groups, each beside a stream as thick as its stock is full. */
export default function Eight({ data, error, reload }: { data?: Overview; error?: ApiError; reload: () => Promise<void> }) {
  const pin = useRef<HTMLDivElement>(null), rows = useRef<(HTMLLIElement | null)[]>([]);
  const [over, setOver] = useState<Group>();
  const [box, setBox] = useState({ w: 0, h: 0, lanes: stage.lanes });
  const groups = data?.groups;
  const units = groups?.reduce((n, g) => n + g.units, 0);

  const measure = useCallback(() => {
    const p = pin.current!.getBoundingClientRect(), h = p.height;
    const lanes = rows.current.map((r) => { const b = r!.getBoundingClientRect(); return { x: (b.right - p.left) / p.width, y: (b.top + b.height / 2 - p.top) / h }; });
    stage.lanes = lanes.map((l) => ({ x: l.x, y: (l.y * h) / innerHeight }));
    setBox({ w: p.width, h, lanes });
  }, []);
  useLayout(() => {
    measure();
    const size = new ResizeObserver(measure); size.observe(pin.current!);
    return () => size.disconnect();
  }, [measure]);
  useEffect(() => { if (groups) stage.shares = GROUPS.map((g) => { const s = groups.find((x) => x.blood_group === g)!; return Math.min(1, s.units / s.target); }); }, [groups]);
  useEffect(() => { stage.lit = over && receivers(over); return () => { stage.lit = undefined; }; }, [over]);

  return (
    <section id="stock" data-act="eight" className={styles.act} aria-labelledby="eight">
      <div ref={pin} className={`${styles.pin} ${styles.eight}`} role="group" aria-label="Blood stock">
        <svg className={styles.still} width={box.w} height={box.h} aria-hidden="true">
          {box.w > 0 && groups && GROUPS.map((g, i) => { const s = groups.find((x) => x.blood_group === g)!; return <path key={g} d={stream(i, box.w, box.h, box.lanes[i])} stroke={hue(g)} strokeWidth={Math.max(1.2, Math.min(1, s.units / s.target) * Math.min(34, box.h * 0.04))} data-dim={(over && !canGive(over, g)) || undefined} />; })}
        </svg>
        <div className={styles.eightHead}>
          <h2 id="eight" data-rise="0">Blood comes in eight groups.</h2>
          <p data-rise="1">Each stream is as thick as the blood bank&apos;s stock is full. A thin one is a shortage.</p>
        </div>
        <div className={styles.eightRows}>
          <ServerNotice error={error} waiting={!data} stale={!!data} retry={() => void reload()} />
          <ul>
            {GROUPS.map((name, i) => {
              const g = groups?.find((x) => x.blood_group === name);
              return (
                <li key={name} ref={(el) => { rows.current[i] = el; }} data-helped={over ? canGive(over, name) : undefined}>
                  <Link href="/compatibility" className={styles.group} style={{ '--hue': hue(name) } as React.CSSProperties} onPointerEnter={() => setOver(name)} onPointerLeave={() => setOver(undefined)} onFocus={() => setOver(name)} onBlur={() => setOver(undefined)}>
                    <span className={styles.groupName}><span aria-hidden="true">{nice(name)}</span><span className="sr">{spoken(name)}</span></span>
                    <span className={styles.groupUnits} key={g?.units}>{g ? plural(g.units, 'unit') : '–'}</span>
                    <span className={styles.groupLevel} data-level={g?.level}>{g ? <>{share(g)}% of target<b>{LEVEL[g.level]}</b></> : ''}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
        <p className={styles.eightNote}>
          {over ? <><strong>{nice(over)}</strong> red cells can go to {receivers(over).map(nice).join(', ')}.</>
            : data ? <><strong>{plural(units!, 'unit')}</strong> in the blood bank, and {plural(data.totals.open_requests, 'request')} waiting.</> : error ? 'Stock levels are not available right now.' : 'Reading stock levels'}
          <Button variant="link" arrow href="/inventory">See the inventory</Button>
        </p>
      </div>
    </section>
  );
}
