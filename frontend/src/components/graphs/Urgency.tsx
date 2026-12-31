'use client';

import React, { useState } from 'react';
import type { Urgency as Level } from '@/lib/api';
import { plural } from '@/lib/format';
import Graph, { graph, Point, Tip } from './Graph';
import styles from './Urgency.module.css';

const LEVELS = [['critical', 'Critical', 'var(--status-critical)'], ['urgent', 'Urgent', 'var(--status-low)'], ['routine', 'Routine', 'var(--status-adequate)']] as const;
const R = 78, C = 110, GAP = 4;
const at = (deg: number) => `${C + R * Math.sin((deg * Math.PI) / 180)} ${C - R * Math.cos((deg * Math.PI) / 180)}`;

/** How pressing the requests were, as one ring in three parts. */
export default function Urgency({ counts }: { counts: Record<Level, number> }) {
  const [over, setOver] = useState<Level>();
  const total = LEVELS.reduce((n, [k]) => n + counts[k], 0), parts = LEVELS.filter(([k]) => counts[k] > 0);
  let turn = 0;
  const arcs = parts.map(([key, name, color]) => { const from = turn, span = (360 * counts[key]) / total; turn += span; const whole = parts.length === 1; const a = from + (whole ? 0 : GAP / 2), b = from + span - (whole ? 0.01 : GAP / 2); return { key, name, color, d: `M${at(a)}A${R} ${R} 0 ${b - a > 180 ? 1 : 0} 1 ${at(Math.max(a + 1, b))}` }; });
  return (
    <Graph label="Requests by urgency" table={{ head: ['Urgency', 'Requests', 'Share'], rows: LEVELS.map(([k, name]) => [name, counts[k], total ? `${Math.round((100 * counts[k]) / total)}%` : '–']) }}>
      {() => (
        <div className={styles.row}>
          <div className={styles.ring} role="img" aria-label={LEVELS.map(([k, name]) => `${name}: ${counts[k]}`).join(', ')}>
            <svg viewBox="0 0 220 220">
              <circle className={styles.track} cx={C} cy={C} r={R} />
              {arcs.map((a) => <path key={a.key} className={`${styles.arc} ${graph.draw}`} pathLength={1} d={a.d} stroke={a.color} data-dim={(over && over !== a.key) || undefined} />)}
            </svg>
            <div className={styles.middle}><strong>{over ? counts[over] : total}</strong><span>{over ?? (total === 1 ? 'request' : 'requests')}</span></div>
          </div>
          <div className={styles.list}>
            {LEVELS.map(([key, name, color]) => (
              <Point key={key} as="div" className={styles.item} label={plural(counts[key], `${key} request`)} onOver={(on) => setOver(on ? key : undefined)} tip={<Tip title={name} rows={[[counts[key], `of ${plural(total, 'request')}`]]} />}>
                <i style={{ backgroundColor: color }} /><span>{name}</span><strong>{counts[key]}</strong>
              </Point>
            ))}
          </div>
        </div>
      )}
    </Graph>
  );
}
