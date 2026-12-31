'use client';

import React, { useState } from 'react';
import type { Group } from '@/lib/api';
import { GROUPS, nice } from '@/lib/format';
import { Choices } from '../Chip/Chip';
import Graph, { graph, Point, ticks, Tip } from './Graph';
import styles from './Pulse.module.css';

export interface Series { actual: number[]; would_have_said: number[]; next: number; error: number; average: number }
export interface Forecast { weeks: string[]; basis: number; ahead: number; groups: Record<Group | 'all', Series> }

const H = 270, TOP = 14, FOOT = 26, LEFT = 30;
const short = (iso: string) => new Date(`${iso}T12:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
const round = (n: number) => +n.toFixed(1);

/** Units issued each week, as a pulse. A plain average is drawn beside what it would have said in every past week, so its mistakes can be seen. */
export default function Pulse({ data }: { data?: Forecast }) {
  const [type, setType] = useState<Group | 'all'>('all');
  const s = data?.groups[type];
  if (!data || !s) return <div className={styles.waiting}>Reading the stock record</div>;
  const low = Math.max(0, round(s.next - s.error)), high = round(s.next + s.error), past = s.actual.length;
  const points = data.weeks.map((week, i) => ({ week: short(week), issued: i < past ? s.actual[i] : undefined, said: i < past ? s.would_have_said[i] : s.next }));
  const steps = ticks(Math.max(...s.actual, ...s.would_have_said, high)), most = steps.at(-1)!;
  return (
    <div className={styles.box}>
      <div className={styles.head}>
        <div><h3>Units issued each week</h3><p>The dashed line is the average of the {data.basis} weeks before.</p></div>
        <Choices label="Blood group" options={(['all', ...GROUPS] as const).map((g) => [g, g === 'all' ? 'All' : nice(g)] as const)} value={type} onChange={setType} />
      </div>
      <Graph key={type} label={`Weekly units issued, ${type === 'all' ? 'all groups' : nice(type)}, with the forecast`} table={{ head: ['Week of', 'Issued', 'Forecast'], rows: points.map((p) => [p.week, p.issued ?? '–', p.issued === undefined ? `${p.said} (${low} to ${high})` : p.said]) }}
        caption={<span className={styles.key}><span><i className={styles.solid} />Issued</span><span><i className={styles.dash} />Forecast</span><span><i className={styles.band} />Likely range</span></span>}>
        {(w) => {
          const x = (i: number) => LEFT + 10 + (i * (w - LEFT - 20)) / (points.length - 1), y = (v: number) => TOP + (1 - v / most) * (H - TOP - FOOT), join = past - 1, every = Math.ceil(points.length / Math.max(3, Math.floor(w / 70)));
          return (
            <svg width={w} height={H} role="group" aria-label={`Weekly units issued: ${s.actual.join(', ')}. Forecast for each of the next ${data.ahead} weeks: ${s.next}, give or take ${s.error}.`}>
              {steps.map((t) => <g key={t}><path className={graph.grid} d={`M${LEFT} ${y(t)}H${w}`} /><text className={graph.axis} x={LEFT - 8} y={y(t)} textAnchor="end" dominantBaseline="central">{t}</text></g>)}
              {/* The band opens out of the last known week instead of floating */}
              <path className={`${styles.range} ${graph.show}`} d={`M${x(join)} ${y(points[join].said)}L${x(join + 1)} ${y(high)}H${x(points.length - 1)}V${y(low)}H${x(join + 1)}Z`} />
              <path className={`${styles.said} ${graph.show}`} d={`M${points.map((p, i) => `${x(i)} ${y(p.said)}`).join('L')}`} />
              <path className={`${styles.pulse} ${graph.draw}`} pathLength={1} d={`M${s.actual.map((v, i) => `${x(i)} ${y(v)}`).join('L')}`} />
              {points.map((p, i) => (
                <Point key={p.week} label={p.issued === undefined ? `Week of ${p.week}: forecast ${p.said}, likely ${low} to ${high}` : `Week of ${p.week}: ${p.issued} issued, forecast then ${p.said}`} className={styles.week}
                  tip={<Tip title={`Week of ${p.week}`} rows={p.issued === undefined ? [[p.said, 'forecast'], [`${low} to ${high}`, 'likely']] : [[p.issued, 'issued'], [p.said, 'forecast then']]} />}>
                  <rect x={x(i) - (w - LEFT) / points.length / 2} y={TOP} width={(w - LEFT) / points.length} height={H - TOP - FOOT} fill="transparent" />
                  <path className={styles.hair} d={`M${x(i)} ${TOP}V${H - FOOT}`} />
                  <circle className={p.issued === undefined ? styles.guess : styles.dot} cx={x(i)} cy={y(p.issued ?? p.said)} r={4} />
                  {(points.length - 1 - i) % every === 0 && <text className={graph.axis} x={x(i)} y={H - 6} textAnchor={i === points.length - 1 ? 'end' : 'middle'}>{p.week}</text>}
                </Point>
              ))}
            </svg>
          );
        }}
      </Graph>
      <p className={styles.explain}><strong>Next {data.ahead} weeks: about {s.next} units a week.</strong> This is a simple average, not machine learning. Over the last {past} weeks it missed by {s.error} units a week on average, against a usual {s.average}, so read it as {low} to {high.toFixed(1)}.</p>
    </div>
  );
}
