import React from 'react';
import type { Group } from '@/lib/api';
import { nice, spoken } from '@/lib/format';
import styles from './BloodTypeBadge.module.css';

export type BloodType = Group;

export default function BloodTypeBadge({ type, size = 'md', className = '' }: { type: BloodType; size?: 'sm' | 'md' | 'lg'; className?: string }) {
  const hue = type.startsWith('AB') ? styles.typeAB : type.startsWith('A') ? styles.typeA : type.startsWith('B') ? styles.typeB : styles.typeO;
  return (
    <span className={[styles.badge, styles[size], hue, type === 'O-' ? styles.universalDonor : '', className].filter(Boolean).join(' ')}>
      <span aria-hidden="true">{nice(type)}</span><span className="sr">{spoken(type)}</span>
    </span>
  );
}
