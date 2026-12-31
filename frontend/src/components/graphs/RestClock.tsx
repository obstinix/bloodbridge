'use client';

import React from 'react';
import type { Donation, Me } from '@/lib/api';
import { day, daysFrom, isoDay, plural } from '@/lib/format';
import { DROP } from '../Logo/Logo';
import Graph, { graph, Point, Tip } from './Graph';
import styles from './RestClock.module.css';

const R = 104, SIZE = 300, C = SIZE / 2, DAY = 86_400_000;
const noon = (iso: string) => new Date(`${iso}T12:00`);
/** Where a date stands on the ring. January is at the top and the year runs clockwise. */
const angle = (iso: string) => { const d = noon(iso), y = d.getFullYear(), start = Date.UTC(y, 0, 1), all = Date.UTC(y + 1, 0, 1) - start; return ((Date.UTC(y, d.getMonth(), d.getDate()) - start) / all) * 360; };
const on = (deg: number, r: number) => [C + r * Math.sin((deg * Math.PI) / 180), C - r * Math.cos((deg * Math.PI) / 180)] as const;
const arc = (from: number, to: number, r: number) => { const span = (((to - from) % 360) + 360) % 360, [x1, y1] = on(from, r), [x2, y2] = on(to, r); return `M${x1} ${y1}A${r} ${r} 0 ${span > 180 ? 1 : 0} 1 ${x2} ${y2}`; };
const later = (iso: string, days: number) => { const d = noon(iso); d.setDate(d.getDate() + days); return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 10); };

/** The past year as a clock: a drop for each donation, an arc for the rest after it, a hand for today, and the day the donor can give again. */
export default function RestClock({ me, donations }: { me: Me; donations: Donation[] }) {
  const rest = me.sex === 'male' ? 90 : 120, today = isoDay(), now = angle(today);
  const given = donations.filter((d) => d.status === 'completed' && daysFrom(d.date) >= 0 && daysFrom(d.date) < 365).sort((a, b) => a.date.localeCompare(b.date));
  const wait = me.eligible_from ? Math.max(0, -daysFrom(me.eligible_from)) : 0;
  const until = (d: Donation) => later(d.date, rest);
  const months = Array.from({ length: 12 }, (_, i) => new Date(2025, i, 1).toLocaleDateString('en-IN', { month: 'short' }));
  return (
    <Graph className={styles.clock} label="Donations and rest over the past year" caption={`Arcs are the ${rest} days of rest after each donation. The hand is today.`}
      table={{ head: ['Donation', 'Rested until'], rows: given.length ? given.map((d) => [day(d.date), day(until(d))]) : [['None in the past year', '–']] }}>
      {() => (
        <svg className={styles.dial} viewBox={`0 0 ${SIZE} ${SIZE}`} role="group" aria-label="One year, January at the top">
          <circle className={styles.track} cx={C} cy={C} r={R} />
          {months.map((m, i) => { const [x, y] = on(i * 30 + 15, R + 32), a = on(i * 30, R - 7), b = on(i * 30, R + 7); return <g key={m}><path className={graph.grid} d={`M${a}L${b}`} /><text className={graph.axis} x={x} y={y} textAnchor="middle" dominantBaseline="central">{m}</text></g>; })}
          {given.map((d) => {
            const from = angle(d.date), ahead = daysFrom(until(d)) < 0;
            return <g key={d.id}><path className={`${styles.rest} ${graph.draw}`} pathLength={1} d={arc(from, ahead ? now : angle(until(d)), R)} />{ahead && <path className={styles.left} d={arc(now, angle(until(d)), R)} />}</g>;
          })}
          {/* Today */}
          <g className={styles.hand} style={{ transform: `rotate(${now}deg)` }}><path d={`M${C} ${C - 62}V${C - R - 12}`} /><circle cx={C} cy={C - R} r={3.5} /></g>
          {given.map((d) => {
            const [x, y] = on(angle(d.date), R);
            return (
              <Point key={d.id} label={`Gave blood on ${day(d.date)}, rested until ${day(until(d))}`} tip={<Tip title={day(d.date)} rows={[['1 unit', d.centre ? `given in ${d.centre.city}` : 'given'], [day(until(d)), 'end of the rest']]} />}>
                <circle cx={x} cy={y} r={16} fill="transparent" />
                <path className={`${styles.drop} ${graph.show}`} d={DROP} transform={`translate(${x} ${y}) scale(1.15) translate(-32 -53.600)`} />
              </Point>
            );
          })}
          {wait > 0 && me.eligible_from && (() => {
            const [x, y] = on(angle(me.eligible_from), R);
            return <Point label={`You can give again from ${day(me.eligible_from)}`} tip={<Tip title={day(me.eligible_from)} rows={[[plural(wait, 'day'), 'from now you can give again']]} />}><circle cx={x} cy={y} r={16} fill="transparent" /><circle className={styles.next} cx={x} cy={y} r={7} /></Point>;
          })()}
          {!given.length && wait === 0 && <Point label="No donation in the past year. You can give now." tip={<Tip title="Today" rows={[['Rested', 'and ready to give']]} />}><circle cx={C} cy={C} r={58} fill="transparent" /></Point>}
          <text className={styles.big} x={C} y={C - 6} textAnchor="middle">{wait > 0 ? wait : 'Ready'}</text>
          <text className={graph.word} x={C} y={C + 18} textAnchor="middle">{wait > 0 ? `${wait === 1 ? 'day' : 'days'} until you can` : 'you can give'}</text>
          <text className={graph.word} x={C} y={C + 34} textAnchor="middle">{wait > 0 ? 'give again' : 'blood now'}</text>
        </svg>
      )}
    </Graph>
  );
}
