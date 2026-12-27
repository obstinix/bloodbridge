'use client';

import React from 'react';
import type { Urgency } from '@/lib/api';
import { HEIGHT, project, STATES, WIDTH } from './outline';
import styles from './IndiaMap.module.css';

export interface Place { city: string; lat: number; lng: number; level: Urgency | 'calm'; label: string; hospitals: number }

const ZOOM = 2.4;

/** A drawing kept inside the site, so it needs no map service. Pressing a city moves towards it. */
export default function IndiaMap({ places, selected, onSelect }: { places: Place[]; selected?: string; onSelect: (city?: string) => void }) {
  const at = places.find((p) => p.city === selected);
  const focus = at && project(at.lat, at.lng);
  const scale = focus ? ZOOM : 1;
  const transform = focus ? `translate(${WIDTH / 2 - focus.x * ZOOM}px, ${HEIGHT / 2 - focus.y * ZOOM}px) scale(${ZOOM})` : undefined;
  return (
    <svg className={styles.map} viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="group" aria-label="Map of India with hospitals by city">
      <g className={styles.world} style={{ transform }}>
        <g className={styles.land} aria-hidden="true">{STATES.map((d, i) => <path key={i} d={d} vectorEffect="non-scaling-stroke" />)}</g>
        {places.map((p) => {
          const { x, y } = project(p.lat, p.lng);
          const r = (p.hospitals ? 7 + p.hospitals * 1.5 : 5) / scale;
          return (
            <g key={p.city} className={`${styles.place} ${styles[p.level]} ${p.city === selected ? styles.on : ''}`} role="button" tabIndex={0} aria-pressed={p.city === selected} aria-label={`${p.city}: ${p.label}`}
              onClick={() => onSelect(p.city === selected ? undefined : p.city)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(p.city === selected ? undefined : p.city); } }}>
              <circle cx={x} cy={y} r={20 / scale} fill="transparent" />
              {p.level === 'critical' && <circle className={styles.ring} cx={x} cy={y} r={r} vectorEffect="non-scaling-stroke" />}
              <circle className={styles.dot} cx={x} cy={y} r={r} vectorEffect="non-scaling-stroke" />
              <text textAnchor={p.lng < 73.4 ? 'end' : 'start'} x={x + (r + 5 / scale) * (p.lng < 73.4 ? -1 : 1)} y={y} dominantBaseline="central" strokeWidth={4 / scale} style={{ '--shrink': 1 / scale } as React.CSSProperties}>{p.city}</text>
            </g>
          );
        })}
      </g>
    </svg>
  );
}
