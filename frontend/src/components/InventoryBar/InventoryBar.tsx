'use client';

import React, { useEffect, useRef, useState } from 'react';
import BloodTypeBadge, { BloodType } from '../BloodTypeBadge/BloodTypeBadge';
import styles from './InventoryBar.module.css';

interface InventoryBarProps {
  bloodType: BloodType;
  units: number;
  maxCapacity: number;
  lastUpdated?: string;
  className?: string;
}

export default function InventoryBar({
  bloodType,
  units,
  maxCapacity,
  lastUpdated,
  className = '',
}: InventoryBarProps) {
  const percent = Math.min(Math.round((units / maxCapacity) * 100), 100);
  const [updated, setUpdated] = useState(false);
  const prevUnitsRef = useRef(units);

  useEffect(() => {
    if (prevUnitsRef.current !== units) {
      setUpdated(true);
      const timer = setTimeout(() => setUpdated(false), 650);
      prevUnitsRef.current = units;
      return () => clearTimeout(timer);
    }
  }, [units]);

  let statusClass = styles.adequate;
  if (percent <= 20) {
    statusClass = styles.critical;
  } else if (percent <= 40) {
    statusClass = styles.low;
  } else if (percent > 70) {
    statusClass = styles.surplus;
  }

  const fillStyle = {
    '--target-width': `${percent}%`,
    width: `${percent}%`,
  } as React.CSSProperties;

  return (
    <div className={`${styles.container} ${updated ? styles.changed : ''} ${className}`}>
      <div className={styles.header}>
        <BloodTypeBadge type={bloodType} size="md" />
        <span className={styles.units}>{units} {units === 1 ? 'unit' : 'units'}</span>
      </div>

      <div className={styles.track} role="img" aria-label={`${percent}% of the target of ${maxCapacity} units`}>
        <div
          className={`${styles.fill} ${statusClass} ${updated ? 'barUpdated' : ''}`}
          style={fillStyle}
        />
      </div>

      <div className={styles.footer}>
        <span className={styles.percentage}>{percent}% of target</span>
        <span className={styles.timestamp}>{lastUpdated}</span>
      </div>
    </div>
  );
}
