'use client';

import React, { useEffect, useRef, useState } from 'react';
import Reel from '../Film/Reel';
import { LEVEL, share } from '../graphs/BloodBags';
import Graph, { Point, Tip } from '../graphs/Graph';
import type { Film } from '@/film/film';
import type { Shot } from '@/film/shots';
import type { StockGroup } from '@/lib/api';
import { canGive, hue } from '@/lib/blood';
import { ago, GROUPS, nice, plural, spoken } from '@/lib/format';
import styles from './Vessels.module.css';

const FULL: [number, number, number, number] = [0, 0, 1, 1];
const SHOT: Shot[] = [{ p: 2.4, at: [0, 0, 0], side: 0.04, rise: 0, size: [33.5, 6], lens: 45, open: 0.7, wide: FULL, phone: FULL, fit: true }, { p: 2.8, at: [0, 0, 0], side: 0.04, rise: 0, size: [33.5, 6], lens: 45, open: 0.7, wide: FULL, phone: FULL, fit: true }];

/**
 * The eight vessels of chapter 3, running with the current stock: as wide and as full as the blood bank holds of each group.
 * Where the film can not run, each vessel is a strip of the same blood, still as wide as its share.
 */
export default function Vessels({ groups }: { groups?: readonly StockGroup[] }) {
  const [over, setOver] = useState<number>(), items = useRef<HTMLDivElement>(null), [live, setLive] = useState(false), at = over === undefined ? undefined : GROUPS[over];
  useEffect(() => { let on = true; void import('@/film/film').then(({ story }) => { if (!on) return; story.over = over ?? -1; story.lit = GROUPS.map((g) => !at || canGive(at, g)); if (groups) story.shares = GROUPS.map((g) => { const x = groups.find((k) => k.blood_group === g)!; return Math.min(1, x.units / x.target); }); }); return () => { on = false; }; }, [groups, over, at]);
  const list = GROUPS.map((g) => groups?.find((x) => x.blood_group === g));
  const each = (f: Film) => f.lanes(0).forEach((l, i) => { const el = items.current?.children[i] as HTMLElement | undefined; if (el) { el.style.left = `${(l.x * 100).toFixed(2)}%`; } });
  if (!groups) return <div className={styles.waiting} aria-hidden="true" />;
  return (
    <Graph className={styles.graph} label="Units in stock against the target of each group" caption="A vessel is as wide and as full as the share of its target. Point at one to see who it can help."
      table={{ head: ['Group', 'Units', 'Target', 'Of target', 'Level', 'Asked for'], rows: list.map((g) => [nice(g!.blood_group), g!.units, g!.target, `${share(g!)}%`, LEVEL[g!.level], g!.requested]) }}>
      {() => (
        <div className={styles.stage} data-live={live || undefined} style={{ '--strip': `url(${process.env.NEXT_PUBLIC_BASE_PATH ?? ''}/film/vessel.webp)` } as React.CSSProperties}>
          <Reel p={2.6} still="flow" className={styles.reel} shots={SHOT} each={each} onLive={() => setLive(true)} />
          <div ref={items} className={styles.items}>
            {list.map((g, i) => (
              <Point key={g!.blood_group} as="div" className={styles.item} style={{ left: `${6.25 + i * 12.5}%`, '--w': Math.min(1, g!.units / g!.target) } as React.CSSProperties} onOver={(on) => setOver(on ? i : undefined)}
                label={`${spoken(g!.blood_group)}: ${plural(g!.units, 'unit')}, ${share(g!)}% of the target of ${g!.target}, ${LEVEL[g!.level].toLowerCase()}`}
                tip={<Tip title={`${nice(g!.blood_group)}, ${LEVEL[g!.level].toLowerCase()}`} rows={[[`${g!.units} of ${g!.target}`, 'units'], [g!.requested, 'asked for'], [g!.changed_at ? ago(g!.changed_at) : 'Not yet', g!.changed_at ? 'last moved' : 'moved']]} />}>
                {!live && <i aria-hidden="true" />}
                <strong style={{ color: hue(g!.blood_group) }}>{nice(g!.blood_group)}</strong><b>{g!.units}<span> {g!.units === 1 ? 'unit' : 'units'}</span></b><small data-level={g!.level}>{LEVEL[g!.level]}</small>
              </Point>
            ))}
          </div>
        </div>
      )}
    </Graph>
  );
}
