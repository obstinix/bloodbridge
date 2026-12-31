'use client';

import React, { useMemo, useState } from 'react';
import type { StockGroup } from '@/lib/api';
import { family, HEX } from '@/lib/blood';
import { ago, GROUPS, nice, plural, spoken } from '@/lib/format';
import BloodTypeBadge from '../BloodTypeBadge/BloodTypeBadge';
import { Choices } from '../Chip/Chip';
import Graph, { graph, Point, Tip } from './Graph';
import styles from './BloodBags.module.css';

const TOP = 26, FLOOR = 122; // where the target and the bottom of the bag are in the drawing
const BAG = 'M22 14h56a10 10 0 0 1 10 10v86a14 14 0 0 1-14 14H26a14 14 0 0 1-14-14V24a10 10 0 0 1 10-10Z';
export const LEVEL = { critical: 'Critical', low: 'Low', adequate: 'Adequate', surplus: 'Well stocked' };
export const share = (g: StockGroup) => Math.round((100 * g.units) / g.target);
const at = (part: number) => FLOOR - (FLOOR - TOP) * part;

/** A blood bag, filled to the share of its target that the blood bank holds. */
export function Bag({ group, units, target }: { group: StockGroup['blood_group']; units: number; target: number }) {
  const level = at(Math.min(1, units / target)), id = `bag-${group.replace('+', 'p').replace('-', 'n')}`;
  return (
    <svg className={styles.bag} viewBox="0 0 100 146" aria-hidden="true">
      <clipPath id={id}><path d={BAG} /></clipPath>
      <path className={styles.skin} d={BAG} />
      <g clipPath={`url(#${id})`}>
        <g className={graph.rise}><g className={styles.level} style={{ transform: `translateY(${level}px)` }}>
          {/* Twice as wide as the bag, so the surface can drift by one wave and start again */}
          {units > 0 && <path className={styles.liquid} fill={HEX[family(group)]} d="M-100 0Q-87.500-3.500-75 0T-50 0T-25 0T0 0T25 0T50 0T75 0T100 0T125 0T150 0T175 0T200 0V140H-100Z" />}
        </g></g>
      </g>
      {/* The marks at 20 and 40 percent, and the target */}
      <path className={styles.mark} d={`M12 ${at(0.2)}h9M12 ${at(0.4)}h9`} />
      <path className={styles.goal} d={`M7 ${TOP}h16M77 ${TOP}h16`} />
      <path className={styles.outline} d={BAG} />
      <path className={styles.outline} d="M43 14V8a7 7 0 0 1 14 0v6M36 124v14M50 124v18M64 124v14" />
    </svg>
  );
}

type Order = 'urgency' | 'name' | 'units';
const SORT: Record<Order, (a: StockGroup, b: StockGroup) => number> = { urgency: (a, b) => a.units / a.target - b.units / b.target, name: (a, b) => GROUPS.indexOf(a.blood_group) - GROUPS.indexOf(b.blood_group), units: (a, b) => b.units - a.units };

/** What the blood bank holds, as bags on a rail. */
export default function BloodBags({ groups, sortable = true }: { groups?: readonly StockGroup[]; sortable?: boolean }) {
  const [order, setOrder] = useState<Order>(sortable ? 'urgency' : 'name');
  const list = useMemo(() => [...(groups ?? [])].sort(SORT[order]), [groups, order]);
  if (!groups) return <div className={styles.rail} aria-hidden="true">{GROUPS.map((g) => <div key={g} className={styles.empty} />)}</div>;
  return (
    <div>
      {sortable && <div className={styles.sort}><span>Sort by</span><Choices label="Sort by" options={[['urgency', 'Shortest first'], ['name', 'Group'], ['units', 'Units']]} value={order} onChange={setOrder} /></div>}
      <Graph label="Units in stock against the target of each group" caption="A bag is full at its target. The small marks stand at 20% (critical) and 40% (low)."
        table={{ head: ['Group', 'Units', 'Target', 'Of target', 'Level', 'Asked for'], rows: list.map((g) => [nice(g.blood_group), g.units, g.target, `${share(g)}%`, LEVEL[g.level], g.requested]) }}>
        {() => (
          <div className={styles.rail} data-few={list.length < 5 || undefined}>
            {list.map((g, i) => (
              <Point key={g.blood_group} as="div" className={styles.item} style={{ '--i': i } as React.CSSProperties} label={`${spoken(g.blood_group)}: ${plural(g.units, 'unit')}, ${share(g)}% of the target of ${g.target}, ${LEVEL[g.level].toLowerCase()}`}
                tip={<Tip title={`${nice(g.blood_group)}, ${LEVEL[g.level].toLowerCase()}`} rows={[[`${g.units} of ${g.target}`, 'units'], [g.requested, 'asked for'], [g.changed_at ? ago(g.changed_at) : 'Not yet', g.changed_at ? 'last moved' : 'moved']]} />}>
                <Bag group={g.blood_group} units={g.units} target={g.target} />
                <BloodTypeBadge type={g.blood_group} />
                <strong key={g.units} className={styles.units}>{plural(g.units, 'unit')}</strong>
                <span className={styles.share}>{share(g)}% of target</span>
                <span className={styles.word} data-level={g.level}>{LEVEL[g.level]}</span>
              </Point>
            ))}
          </div>
        )}
      </Graph>
    </div>
  );
}
