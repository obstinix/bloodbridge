'use client';

import React from 'react';
import type { StockGroup } from '@/lib/api';
import { family, HEX, hue } from '@/lib/blood';
import { nice, plural, spoken } from '@/lib/format';
import Graph, { graph, Point, Tip } from './Graph';

const ROW = 34, HEAD = 26;

/** What hospitals ask for on one side of the line, and what the blood bank holds on the other, at the same scale. */
export default function AskedHeld({ groups }: { groups: readonly StockGroup[] }) {
  const asked = Math.max(1, ...groups.map((g) => g.requested)), held = Math.max(1, ...groups.map((g) => g.units));
  return (
    <Graph label="Units asked for and units held, by group" caption="Both sides use the same scale. Units held may also be promised to other groups."
      table={{ head: ['Group', 'Asked for', 'Held'], rows: groups.map((g) => [nice(g.blood_group), g.requested, g.units]) }}>
      {(w) => {
        const gutter = 26, s = (w - 2 * gutter - 76) / (Math.max(asked, held * 0.16) + held), mid = gutter + 36 + Math.max(asked, held * 0.16) * s;
        return (
          <svg width={w} height={HEAD + groups.length * ROW} role="group" aria-label="Asked for on the left, held on the right">
            <text className={graph.word} x={mid - gutter} y={10} textAnchor="end">Asked for</text><text className={graph.word} x={mid + gutter} y={10}>Held</text>
            {groups.map((g, i) => {
              const y = HEAD + i * ROW, color = HEX[family(g.blood_group)], short = g.requested > g.units;
              return (
                <Point key={g.blood_group} style={{ '--i': i } as React.CSSProperties} label={`${spoken(g.blood_group)}: ${plural(g.requested, 'unit')} asked for, ${g.units} held${short ? ', not enough of this group' : ''}`}
                  tip={<Tip title={nice(g.blood_group)} rows={[[g.requested, 'asked for'], [g.units, 'held'], ...(short ? [[g.requested - g.units, 'more needed, or another suitable group'] as [number, string]] : [])]} />}>
                  <rect x={0} y={y} width={w} height={ROW} fill="transparent" />
                  <text className={graph.group} x={mid} y={y + ROW / 2} textAnchor="middle" dominantBaseline="central" fill={hue(g.blood_group)}>{nice(g.blood_group)}</text>
                  {/* Asked for is an outline: blood that is wanted, not blood that is there */}
                  {g.requested > 0 && <rect className={graph.spreadLeft} x={mid - gutter - g.requested * s} y={y + 9} width={g.requested * s} height={ROW - 18} rx={3} fill="none" stroke="var(--ink)" strokeWidth={1.4} />}
                  {g.units > 0 && <rect className={graph.spread} x={mid + gutter} y={y + 9} width={g.units * s} height={ROW - 18} rx={3} fill={color} />}
                  <text className={graph.strong} x={mid - gutter - g.requested * s - 8} y={y + ROW / 2} textAnchor="end" dominantBaseline="central">{g.requested}</text>
                  <text className={graph.strong} x={mid + gutter + g.units * s + 8} y={y + ROW / 2} dominantBaseline="central">{g.units}</text>
                </Point>
              );
            })}
          </svg>
        );
      }}
    </Graph>
  );
}
