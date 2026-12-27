'use client';

import React, { useState } from 'react';
import { Area, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { Group } from '@/lib/api';
import { GROUPS, nice, spoken } from '@/lib/format';
import styles from './ForecastChart.module.css';

export interface Series { actual: number[]; would_have_said: number[]; next: number; error: number; average: number }
export interface Forecast { weeks: string[]; basis: number; ahead: number; groups: Record<Group | 'all', Series> }

const short = (iso: string) => new Date(`${iso}T12:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

/** A plain average, drawn beside what it would have said in every past week, so its mistakes can be seen. */
export default function ForecastChart({ data }: { data?: Forecast }) {
  const [type, setType] = useState<Group | 'all'>('all');
  const s = data?.groups[type];
  const points = data && s ? data.weeks.map((week, i) => {
    const past = i < s.actual.length;
    return { week: short(week), issued: past ? s.actual[i] : null, forecast: past ? s.would_have_said[i] : s.next, band: past ? null : [Math.max(0, +(s.next - s.error).toFixed(1)), +(s.next + s.error).toFixed(1)] };
  }) : [];
  // The band starts at the last known week, so it opens out of the line instead of floating.
  const joint = s ? s.actual.length - 1 : -1;
  if (points[joint]) points[joint].band = [points[joint].forecast, points[joint].forecast];

  return (
    <div className={styles.container}>
      <div className={styles.header}>
        <div className={styles.titleArea}><h3 className={styles.title}>Units issued each week</h3><span className={styles.subtitle}>The dashed line is the average of the {data?.basis ?? 4} weeks before</span></div>
        <div className={styles.chips} role="group" aria-label="Blood group">
          {(['all', ...GROUPS] as const).map((g) => <button key={g} aria-label={g === 'all' ? 'All groups' : spoken(g)} aria-pressed={type === g} onClick={() => setType(g)} className={`${styles.chip} ${type === g ? styles.activeChip : ''}`}>{g === 'all' ? 'All' : nice(g)}</button>)}
        </div>
      </div>
      <div className={styles.chartWrapper} role="img" aria-label={s ? `Weekly units issued: ${s.actual.join(', ')}. Forecast for each of the next two weeks: ${s.next}, give or take ${s.error}.` : 'Loading the forecast'}>
        {s && <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={points} margin={{ top: 10, right: 10, left: -20, bottom: 0 }} accessibilityLayer={false}>
            <CartesianGrid stroke="var(--hairline-mid)" strokeDasharray="4 4" vertical={false} />
            <XAxis dataKey="week" stroke="var(--ink-subtle)" fontSize={11} tickLine={false} fontFamily="var(--font-mono)" minTickGap={16} />
            <YAxis stroke="var(--ink-subtle)" fontSize={11} tickLine={false} axisLine={false} fontFamily="var(--font-mono)" allowDecimals={false} />
            <Tooltip content={({ active, payload }) => {
              const p = active && payload?.[0]?.payload as (typeof points)[number] | undefined;
              return p ? <div className={styles.tooltip}><div className={styles.tooltipTitle}>Week of {p.week}</div>{p.issued !== null ? <><div>Issued: <strong>{p.issued}</strong></div><div>Forecast then: <strong>{p.forecast}</strong></div></> : <div>Forecast: <strong>{p.forecast}</strong>, likely {p.band?.[0]} to {p.band?.[1]}</div>}</div> : null;
            }} />
            <Area type="linear" dataKey="band" stroke="none" fill="var(--crimson)" fillOpacity={0.18} isAnimationActive={false} />
            <Line type="monotone" dataKey="issued" stroke="var(--ink)" strokeWidth={2} dot={{ r: 2.5, fill: 'var(--ink)', strokeWidth: 0 }} animationDuration={800} />
            <Line type="monotone" dataKey="forecast" stroke="var(--crimson-text)" strokeWidth={2} strokeDasharray="6 4" dot={false} animationDuration={800} />
          </ComposedChart>
        </ResponsiveContainer>}
      </div>
      <p className={styles.explain}>{s && data ? <><strong>Next {data.ahead} weeks: about {s.next} units a week.</strong> This is a simple average, not machine learning. Over the last {s.actual.length} weeks it missed by {s.error} units a week on average, against a usual {s.average}, so read it as {Math.max(0, +(s.next - s.error).toFixed(1))} to {(s.next + s.error).toFixed(1)}.</> : 'Reading the stock record'}</p>
    </div>
  );
}
