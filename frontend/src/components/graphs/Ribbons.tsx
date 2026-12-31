'use client';

import React, { useState } from 'react';
import type { Group, StockGroup } from '@/lib/api';
import { BLOOD, canGive, hue, receivers } from '@/lib/blood';
import { GROUPS, nice, plural, spoken } from '@/lib/format';
import Graph, { graph, Point, Tip } from './Graph';
import styles from './Ribbons.module.css';

const H = 440, GAP = 14, PAD = 10;
type End = { side: 'give' | 'take'; group: Group };

/** Every group in stock, and every patient it could go to. A ribbon is as thick as the units held. */
export default function Ribbons({ groups, chosen }: { groups: readonly StockGroup[]; chosen?: End }) {
  const [over, setOver] = useState<End>();
  const focus = over ?? chosen;
  const units = Object.fromEntries(groups.map((g) => [g.blood_group, g.units])) as Record<Group, number>;
  const can = GROUPS.map((p) => GROUPS.filter((d) => canGive(d, p))), sums = can.map((d) => d.reduce((n, g) => n + units[g], 0));
  const scale = (H - 2 * PAD - 7 * GAP) / Math.max(1, sums.reduce((a, b) => a + b, 0));
  // A patient's block is as tall as everything that suits them. A donor group's block is only as tall as its own stock.
  let y = PAD;
  const right = GROUPS.map((group, i) => { const h = Math.max(2, sums[i] * scale), from = y; y += h + GAP; let inside = from; return { group, y: from, h, total: sums[i], slots: Object.fromEntries(can[i].map((d) => { const t = units[d] * scale, s = inside; inside += t; return [d, s]; })) as Record<string, number> }; });
  const left = GROUPS.map((group, i) => { const h = Math.max(2, units[group] * scale), mid = PAD + ((H - 2 * PAD) / 8) * (i + 0.5); return { group, y: mid - h / 2, h }; });
  const lit = (d: Group, p: Group) => !focus || (focus.side === 'give' ? focus.group === d : focus.group === p);
  const list = (all: Group[]) => all.map(nice).join(', ');

  return (
    <Graph label="Which stock could go to which patients" caption="Left, the units held. Right, the patients they suit. Point at a group, or use the arrow keys, to follow one."
      table={{ head: ['Donor group', 'Units held', 'Can go to'], rows: GROUPS.map((g) => [nice(g), units[g], list(receivers(g))]) }}>
      {(w) => {
        const x1 = 74, x2 = w - 82, c = (x2 - x1) * 0.45;
        return (
          <svg width={w} height={H} role="group" aria-label="Donor groups on the left, patients on the right">
            {left.flatMap((l) => right.filter((r) => canGive(l.group, r.group)).map((r) => {
              const t = Math.max(1, units[l.group] * scale), a = l.y, b = r.slots[l.group];
              return units[l.group] > 0 && <path key={`${l.group}${r.group}`} className={`${styles.ribbon} ${graph.show}`} data-lit={focus ? lit(l.group, r.group) : undefined} fill={BLOOD}
                d={`M${x1} ${a}C${x1 + c} ${a} ${x2 - c} ${b} ${x2} ${b}V${b + t}C${x2 - c} ${b + t} ${x1 + c} ${a + t} ${x1} ${a + t}Z`} />;
            }))}
            {left.map((l) => (
              <Point key={l.group} label={`${spoken(l.group)}, ${plural(units[l.group], 'unit')} held, can go to ${receivers(l.group).map(spoken).join(', ')}`} onOver={(on) => setOver(on ? { side: 'give', group: l.group } : undefined)}
                tip={<Tip title={`${nice(l.group)} can go to ${list(receivers(l.group))}`} rows={[[units[l.group], units[l.group] === 1 ? 'unit held' : 'units held']]} />}>
                <rect x={0} y={l.y + l.h / 2 - 20} width={x1} height={40} fill="transparent" />
                <rect x={x1 - 5} y={l.y} width={5} height={l.h} fill={hue(l.group)} />
                <text className={graph.group} x={0} y={l.y + l.h / 2} dominantBaseline="central" fill={hue(l.group)}>{nice(l.group)}</text>
                <text className={graph.axis} x={x1 - 12} y={l.y + l.h / 2} textAnchor="end" dominantBaseline="central">{units[l.group]}</text>
              </Point>
            ))}
            {right.map((r) => (
              <Point key={r.group} label={`A ${spoken(r.group)} patient: ${plural(r.total, 'suitable unit')} in stock`} onOver={(on) => setOver(on ? { side: 'take', group: r.group } : undefined)}
                tip={<Tip title={`A patient with ${nice(r.group)}`} rows={[[r.total, r.total === 1 ? 'suitable unit' : 'suitable units']]} />}>
                <rect x={x2} y={r.y + r.h / 2 - Math.max(9, r.h / 2)} width={w - x2} height={Math.max(18, r.h)} fill="transparent" />
                <rect x={x2} y={r.y} width={5} height={r.h} fill={hue(r.group)} />
                <text className={graph.group} x={x2 + 14} y={r.y + r.h / 2} dominantBaseline="central" fill={hue(r.group)}>{nice(r.group)}</text>
                <text className={graph.axis} x={w} y={r.y + r.h / 2} textAnchor="end" dominantBaseline="central">{r.total}</text>
              </Point>
            ))}
          </svg>
        );
      }}
    </Graph>
  );
}
