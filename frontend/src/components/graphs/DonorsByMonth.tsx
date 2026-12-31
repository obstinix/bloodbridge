'use client';

import React from 'react';
import { plural } from '@/lib/format';
import Graph, { graph, Point, ticks, Tip } from './Graph';

const H = 280, TOP = 22, FOOT = 28;

/** Registered donors at the end of each month, as tubes that fill up. */
export default function DonorsByMonth({ months }: { months: { month: string; donors: number }[] }) {
  const most = ticks(Math.max(...months.map((m) => m.donors))).at(-1)!, floor = H - FOOT, y = (n: number) => floor - (n / most) * (floor - TOP);
  const name = (iso: string, long = false) => new Date(`${iso}T12:00`).toLocaleDateString('en-IN', long ? { month: 'long', year: 'numeric' } : { month: 'short' });
  return (
    <Graph label="Registered donors at the end of each month" caption={`Each tube holds ${most}.`} table={{ head: ['Month', 'Donors'], rows: months.map((m) => [name(m.month, true), m.donors]) }}>
      {(w) => {
        const step = w / months.length, wide = Math.min(44, step * 0.6);
        return (
          <svg width={w} height={H} role="group" aria-label="Six months, the latest on the right">
            {months.map((m, i) => {
              const x = step * (i + 0.5) - wide / 2, r = wide / 2, tube = `M${x} ${TOP}V${floor - r}A${r} ${r} 0 0 0 ${x + wide} ${floor - r}V${TOP}`, id = `tube-${i}`;
              return (
                <Point key={m.month} style={{ '--i': i } as React.CSSProperties} label={`${name(m.month, true)}: ${plural(m.donors, 'donor')}`} tip={<Tip title={name(m.month, true)} rows={[[m.donors, 'registered donors']]} />}>
                  <rect x={step * i} y={0} width={step} height={H} fill="transparent" />
                  <clipPath id={id}><path d={`${tube}Z`} /></clipPath>
                  <g clipPath={`url(#${id})`}><rect className={graph.rise} x={x} y={y(m.donors)} width={wide} height={floor - y(m.donors)} fill="var(--crimson)" fillOpacity={i === months.length - 1 ? 1 : 0.55} /></g>
                  <path d={tube} fill="none" stroke="var(--ink-subtle)" strokeWidth={1.4} />
                  <text className={graph.strong} x={x + r} y={y(m.donors) - 8} textAnchor="middle">{m.donors}</text>
                  <text className={graph.axis} x={x + r} y={H - 6} textAnchor="middle">{name(m.month)}</text>
                </Point>
              );
            })}
          </svg>
        );
      }}
    </Graph>
  );
}
