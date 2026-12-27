'use client';

import React, { useEffect, useState } from 'react';
import type { Group } from '@/lib/api';
import { GROUPS, nice, spoken, time } from '@/lib/format';
import { useOverview } from '@/lib/session';
import styles from './embed.module.css';

/** Shown inside other people's pages, so it has no menu, no banner and no links that would replace their page. */
export default function WidgetEmbedPage() {
  const { data, error, updatedAt } = useOverview();
  const [options, setOptions] = useState<{ light: boolean; types: Group[] }>();
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    const asked = q.get('types')?.split(',') ?? [];
    const types = GROUPS.filter((g) => asked.includes(g));
    setOptions({ light: q.get('theme') === 'light', types: types.length ? types : GROUPS });
  }, []);
  if (!options) return null;
  const { light, types } = options;
  return (
    <main id="main" className={`${styles.embedContainer} ${light ? styles.embedContainerLight : ''}`}>
      <h1 className="sr">Blood stock</h1>
      <div className={`${styles.logoRow} ${light ? styles.logoRowLight : ''}`}>
        <a href={`${process.env.NEXT_PUBLIC_BASE_PATH}/`} target="_blank" rel="noopener" className={`${styles.brand} ${light ? styles.brandLight : ''}`}>
          <svg width="12" height="12" viewBox="0 0 24 24" fill="#C41E3A" aria-hidden="true"><path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z" /></svg><span>BloodBridge</span><span className="sr"> (opens in a new tab)</span>
        </a>
        <span className={`${styles.badge} ${light ? styles.badgeLight : ''}`}>{updatedAt ? `${error ? 'As of' : 'Live'} ${time(updatedAt)}` : error ? 'Offline' : 'Connecting'}</span>
      </div>
      <div className={styles.grid}>
        {data?.groups.filter((g) => types.includes(g.blood_group)).map((g) => {
          const percent = Math.min(100, Math.round((100 * g.units) / g.target));
          return (
            <div key={g.blood_group} className={styles.miniBar}>
              <div className={styles.barHeader}><span className={styles.barLabel}><span aria-hidden="true">{nice(g.blood_group)}</span><span className="sr">{spoken(g.blood_group)}</span></span><span className={styles.barValue} style={{ color: light ? '#555' : 'var(--ink-muted)' }}>{g.units} units, {percent}% of target</span></div>
              <div className={`${styles.track} ${light ? styles.trackLight : ''}`}><div className={styles.fill} style={{ width: `${percent}%`, backgroundColor: `var(--status-${g.level})` }} /></div>
            </div>
          );
        })}
        {!data && <p style={{ padding: '16px 0', color: light ? '#555' : 'var(--ink-muted)', fontSize: 13 }}>{error ? 'The blood bank is not answering. This will try again by itself.' : 'Reading stock levels'}</p>}
      </div>
      {data?.demo && <p className={styles.demo} style={{ color: light ? '#555' : 'var(--ink-muted)' }}>Demonstration figures</p>}
    </main>
  );
}
