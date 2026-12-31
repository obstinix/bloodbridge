'use client';

import React, { useMemo, useState } from 'react';
import type { StockGroup } from '@/lib/api';
import { ago, GROUPS, nice, plural, spoken } from '@/lib/format';
import BloodTypeBadge from '../BloodTypeBadge/BloodTypeBadge';
import { Choices } from '../Chip/Chip';
import Graph, { Point, Tip } from './Graph';
import styles from './BloodBags.module.css';

export const LEVEL = { critical: 'Critical', low: 'Low', adequate: 'Adequate', surplus: 'Well stocked' };
export const share = (g: StockGroup) => Math.round((100 * g.units) / g.target);

const EMPTY = 0.773, FULL = 0.291; // where the blood stands in the two pictures, from the top
/** A blood bag, filled to the share of its target that the blood bank holds. Two pictures of the same bag meet at the level. */
export function Bag({ units, target }: { units: number; target: number }) {
  const at = EMPTY + (FULL - EMPTY) * Math.min(1, units / target), base = process.env.NEXT_PUBLIC_BASE_PATH ?? '';
  return (
    <span className={styles.bag} style={{ '--at': `${(at * 100).toFixed(1)}%` } as React.CSSProperties} aria-hidden="true">
      <img src={`${base}/film/bag-empty-small.webp`} alt="" width={260} height={425} decoding="async" className={styles.low} /><img src={`${base}/film/bag-full-small.webp`} alt="" width={260} height={425} decoding="async" className={styles.high} />
    </span>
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
      <Graph label="Units in stock against the target of each group" caption="A bag is full at its target. Below 20% is critical, and below 40% is low."
        table={{ head: ['Group', 'Units', 'Target', 'Of target', 'Level', 'Asked for'], rows: list.map((g) => [nice(g.blood_group), g.units, g.target, `${share(g)}%`, LEVEL[g.level], g.requested]) }}>
        {() => (
          <div className={styles.rail} data-few={list.length < 5 || undefined}>
            {list.map((g, i) => (
              <Point key={g.blood_group} as="div" className={styles.item} style={{ '--i': i } as React.CSSProperties} label={`${spoken(g.blood_group)}: ${plural(g.units, 'unit')}, ${share(g)}% of the target of ${g.target}, ${LEVEL[g.level].toLowerCase()}`}
                tip={<Tip title={`${nice(g.blood_group)}, ${LEVEL[g.level].toLowerCase()}`} rows={[[`${g.units} of ${g.target}`, 'units'], [g.requested, 'asked for'], [g.changed_at ? ago(g.changed_at) : 'Not yet', g.changed_at ? 'last moved' : 'moved']]} />}>
                <Bag units={g.units} target={g.target} />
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
