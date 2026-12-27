'use client';

import React from 'react';
import { Award, Droplet, Flame, ShieldPlus, Trophy } from 'lucide-react';
import type { Badge } from '@/lib/badges';
import styles from './BadgeGrid.module.css';

const ICONS: Record<string, typeof Award> = { first: Droplet, steady: Flame, five: Award, ten: Trophy, rare: ShieldPlus };

export default function BadgeGrid({ badges }: { badges: Badge[] }) {
  return (
    <div className={styles.container}>
      <h2 className={styles.title}>Achievements &amp; Milestones</h2>
      <ul className={styles.grid}>
        {badges.map((b) => {
          const Icon = ICONS[b.id], earned = b.have >= b.need;
          return (
            <li key={b.id} className={`${styles.card} ${earned ? styles.unlocked : styles.locked}`}>
              <div className={styles.iconWrapper}><Icon size={20} aria-hidden="true" /></div>
              <span className={styles.name}>{b.name}</span>
              <span className={styles.desc}>{b.rule}</span>
              <span className={styles.progress}>{earned ? 'Earned' : b.need > 1 ? `${b.have} of ${b.need}` : 'Not yet'}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
