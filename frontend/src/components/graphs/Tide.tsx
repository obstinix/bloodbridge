'use client';

import React from 'react';
import type { Group } from '@/lib/api';
import { family, HEX, hue } from '@/lib/blood';
import { nice, plural, spoken } from '@/lib/format';
import Graph, { graph, Point, Tip } from './Graph';

const H = 300, LABEL = 34;
/** A column that ends in the curve of a drop. */
const column = (x: number, w: number, from: number, to: number) => { const r = Math.min(w / 2, Math.abs(to - from)), s = Math.sign(to - from) || 1; return `M${x} ${from}V${to - s * r}Q${x} ${to} ${x + w / 2} ${to}Q${x + w} ${to} ${x + w} ${to - s * r}V${from}Z`; };

/** Units that came in stand above the line, units that went out hang below it. */
export default function Tide({ groups }: { groups: { blood_group: Group; received: number; issued: number }[] }) {
  const up = Math.max(1, ...groups.map((g) => g.received)), down = Math.max(1, ...groups.map((g) => g.issued)), s = (H - 2 * 20 - LABEL) / (up + down), top = 20 + up * s, low = top + LABEL;
  return (
    <Graph label="Units received and issued, by group" caption="Received above, issued below, at the same scale."
      table={{ head: ['Group', 'Received', 'Issued', 'Change'], rows: groups.map((g) => [nice(g.blood_group), g.received, g.issued, `${g.received - g.issued > 0 ? '+' : g.received < g.issued ? '−' : ''}${Math.abs(g.received - g.issued)}`]) }}>
      {(w) => {
        const step = w / groups.length, wide = Math.min(34, step * 0.56);
        return (
          <svg width={w} height={H} role="group" aria-label="Received above the line, issued below">
            <path className={graph.base} d={`M0 ${top}H${w}M0 ${low}H${w}`} />
            {groups.map((g, i) => {
              const mid = step * (i + 0.5), color = HEX[family(g.blood_group)];
              return (
                <Point key={g.blood_group} style={{ '--i': i } as React.CSSProperties} label={`${spoken(g.blood_group)}: ${plural(g.received, 'unit')} received, ${g.issued} issued`} tip={<Tip title={nice(g.blood_group)} rows={[[g.received, 'received'], [g.issued, 'issued']]} />}>
                  <rect x={step * i} y={0} width={step} height={H} fill="transparent" />
                  {g.received > 0 && <path className={graph.rise} d={column(mid - wide / 2, wide, top, top - g.received * s)} fill={color} />}
                  {g.issued > 0 && <path className={graph.sink} d={column(mid - wide / 2, wide, low, low + g.issued * s)} fill={color} fillOpacity={0.28} stroke={hue(g.blood_group)} strokeWidth={1.4} />}
                  <text className={graph.group} x={mid} y={(top + low) / 2} textAnchor="middle" dominantBaseline="central" fill={hue(g.blood_group)}>{nice(g.blood_group)}</text>
                  <text className={graph.strong} x={mid} y={top - g.received * s - 7} textAnchor="middle">{g.received}</text>
                  <text className={graph.strong} x={mid} y={low + g.issued * s + 16} textAnchor="middle">{g.issued}</text>
                </Point>
              );
            })}
          </svg>
        );
      }}
    </Graph>
  );
}
