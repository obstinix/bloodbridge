import React from 'react';
import BloodTypeBadge, { BloodType } from '../BloodTypeBadge/BloodTypeBadge';
import Button from '../Button/Button';
import styles from './RequestCard.module.css';

interface RequestCardProps {
  id: string | number;
  bloodType: BloodType;
  unitsNeeded: number;
  urgency: 'critical' | 'urgent' | 'routine' | 'standard';
  hospital: string;
  location: string;
  /** Kilometres. Only known between two cities. */
  distance?: number;
  postedAt: string;
  onAccept?: (id: string) => void;
  onViewDetails?: (id: string) => void;
  /** Anything below the card's line, such as an offer that needs confirming. */
  children?: React.ReactNode;
  className?: string;
}

export default function RequestCard({ id, bloodType, unitsNeeded, urgency, hospital, location, distance, postedAt, onAccept, onViewDetails, children, className = '' }: RequestCardProps) {
  const [edge, pill] = urgency === 'critical' ? [styles.critical, styles.urgencyPillCritical] : urgency === 'urgent' ? [styles.urgent, styles.urgencyPillUrgent] : [styles.standard, styles.urgencyPillStandard];
  return (
    <article className={`${styles.card} ${edge} ${className}`}>
      <div className={styles.topRow}>
        <div className={styles.badgeGroup}><BloodTypeBadge type={bloodType} size="md" /><span className={styles.unitsLabel}>{unitsNeeded} {unitsNeeded === 1 ? 'unit' : 'units'}</span></div>
        <span className={`${styles.urgencyPill} ${pill}`}>{urgency}</span>
      </div>
      <div className={styles.middleSection}>
        <h3 className={styles.hospitalName}>{hospital}</h3>
        <div className={styles.metaLine}><span>{location}</span>{distance !== undefined && <><span className={styles.bullet}>•</span><span>{distance.toFixed(1)} km away</span></>}</div>
      </div>
      <div className={styles.bottomRow}>
        <span className={styles.postedTime}>{postedAt}</span>
        <div className={styles.actions}>
          {onViewDetails && <Button variant="ghost" size="sm" onClick={() => onViewDetails(String(id))}>Details</Button>}
          {onAccept && <Button size="sm" onClick={() => onAccept(String(id))}>Accept</Button>}
          {children}
        </div>
      </div>
    </article>
  );
}
