'use client';

import React from 'react';
import type { StockGroup } from '@/lib/api';
import { hue } from '@/lib/blood';
import { nice, plural } from '@/lib/format';
import Graph, { graph, Point, Tip } from './Graph';
import styles from './Runway.module.css';

export interface Alert extends StockGroup { critical_at: number; per_week: number; history: number[]; ahead: number[]; days_to_critical: number | null; donors_ready: number; same_group_ready: number }
const H = 150, TOP = 22, FOOT = 24;

/** The stock of the last four weeks, and where it leads in two more if nothing comes in. The ground runs out where it meets the critical line. */
export default function Runway({ alert: a }: { alert: Alert }) {
  // The server sends every fourth day behind, the last being today, and every second day ahead
  const past = a.history.map((units, i) => ({ d: (i - a.history.length + 1) * 4, units })), future = a.ahead.map((units, i) => ({ d: (i + 1) * 2, units }));
  const all = [...past, ...future], first = past[0].d, last = future.at(-1)?.d ?? 0, most = Math.max(...all.map((p) => p.units), a.critical_at * 1.7, 1);
  const when = (d: number) => (d === 0 ? 'Today' : d < 0 ? `${-d} days ago` : `In ${d} days`);
  const left = a.level === 'critical' ? 'Below the line now' : a.days_to_critical === null ? 'More than two weeks left' : `${plural(a.days_to_critical, 'day')} left`;
  const color = hue(a.blood_group);
  return (
    <Graph label={`Stock of ${nice(a.blood_group)} and its critical line`} table={{ head: ['Day', 'Units'], rows: all.map((p) => [when(p.d), p.units]) }}>
      {(w) => {
        const x = (d: number) => 8 + ((d - first) / (last - first)) * (w - 16), y = (u: number) => TOP + (1 - u / most) * (H - TOP - FOOT), line = (list: { d: number; units: number }[]) => list.map((p) => `${x(p.d)} ${y(p.units)}`).join('L');
        const edge = y(a.critical_at), now = past.at(-1)!, id = `run-${a.blood_group}`, meet = a.days_to_critical ?? 0;
        return (
          <svg width={w} height={H} role="group" aria-label={`Stock went from ${a.history[0]} to ${a.units} units in four weeks, and may reach ${a.ahead.at(-1)} in two more. Critical at ${a.critical_at}. ${left}.`}>
            <clipPath id={`${id}-over`}><rect x={0} y={0} width={w} height={edge} /></clipPath><clipPath id={`${id}-under`}><rect x={0} y={edge} width={w} height={H} /></clipPath>
            {/* The room between the stock and the line is the runway */}
            <path className={graph.show} clipPath={`url(#${id}-over)`} d={`M${line(all)}L${x(last)} ${edge}L${x(first)} ${edge}Z`} fill={color} fillOpacity={0.2} />
            <path className={graph.show} clipPath={`url(#${id}-under)`} d={`M${line(all)}L${x(last)} ${edge}L${x(first)} ${edge}Z`} fill="var(--crimson)" fillOpacity={0.32} />
            <path className={styles.now} d={`M${x(0)} ${TOP - 6}V${H - FOOT}`} />
            <path className={styles.edge} d={`M0 ${edge}H${w}`} /><text className={graph.word} x={0} y={edge + 15}>critical at {a.critical_at}</text>
            <path className={`${styles.line} ${graph.draw}`} pathLength={1} style={{ strokeDasharray: 1 }} d={`M${line(past)}`} stroke={color} />
            <path className={`${styles.line} ${graph.show}`} strokeDasharray="2 5" d={`M${line([now, ...future])}`} stroke={color} />
            {a.level !== 'critical' && a.days_to_critical !== null && <circle className={styles.meet} cx={x(meet)} cy={edge} r={5} />}
            <text className={graph.strong} x={Math.min(w - 4, Math.max(4, x(a.level === 'critical' ? 0 : meet)))} y={12} textAnchor={a.level === 'critical' || meet > 7 ? 'end' : 'middle'}>{left}</text>
            {all.map((p) => <Point key={p.d} label={`${when(p.d)}: ${p.units} units${p.d > 0 ? ', if nothing comes in' : ''}`} tip={<Tip title={when(p.d)} rows={[[p.units, p.d > 0 ? 'units, if nothing comes in' : 'units']]} />}>
              <rect x={x(p.d) - Math.max(6, (w / all.length) / 2)} y={TOP} width={Math.max(12, w / all.length)} height={H - TOP - FOOT} fill="transparent" /><circle className={styles.dot} cx={x(p.d)} cy={y(p.units)} r={p.d === 0 ? 4.5 : 2.5} fill={color} /></Point>)}
            <text className={graph.axis} x={0} y={H - 4}>4 weeks ago</text><text className={graph.axis} x={x(0)} y={H - 4} textAnchor="middle">today</text><text className={graph.axis} x={w} y={H - 4} textAnchor="end">2 weeks on</text>
          </svg>
        );
      }}
    </Graph>
  );
}
