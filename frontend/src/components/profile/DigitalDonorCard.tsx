'use client';

import React, { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import type { Card } from '@/lib/api';
import { nice } from '@/lib/format';
import styles from './DigitalDonorCard.module.css';

export default function DigitalDonorCard({ card, link }: { card: Card; link: string }) {
  const [flipped, setFlipped] = useState(false);
  return (
    <button className={styles.perspective} onClick={() => setFlipped(!flipped)} aria-label={flipped ? 'Donor card, code side. Turn it over.' : `Donor card of ${card.name}, ${nice(card.blood_group)}. Turn it over to see the code.`}>
      <span className={`${styles.flipCardInner} ${flipped ? styles.flipped : ''}`}>
        <span className={styles.flipCardFront}>
          <svg className={styles.bgDropPattern} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z" /></svg>
          <span className={styles.topRow}>
            <span className={styles.logoArea}><svg className={styles.logoIcon} width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z" /></svg><span className={styles.logoText}><span className={styles.logoTextItalic}>Blood</span>Bridge</span></span>
            <span className={styles.bloodType}>{nice(card.blood_group)}</span>
          </span>
          <span className={styles.bottomRow}>
            <span className={styles.donorMeta}><span className={styles.name}>{card.name}</span><span className={styles.badge}>{card.confirmed_by_staff ? 'Confirmed by staff' : 'Registered donor'}</span></span>
            <span className={styles.expirySection}><span className={styles.expiryLabel}>Since</span><span className={styles.expiryDate}>{card.since.slice(5, 7)}/{card.since.slice(0, 4)}</span></span>
          </span>
        </span>
        <span className={styles.flipCardBack}>
          <span className={styles.backContent}><span className={styles.qrWrapper}>{link && <QRCodeSVG value={link} size={92} bgColor="#FFFFFF" fgColor="#080808" level="M" title="Scan to check this card" />}</span><span className={styles.donorId}>Scan to check this card</span></span>
        </span>
      </span>
    </button>
  );
}
