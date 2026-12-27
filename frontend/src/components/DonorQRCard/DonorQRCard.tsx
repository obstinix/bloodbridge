'use client';

import React, { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { useCardTilt } from '@/hooks/useCardTilt';
import { day, nice, plural } from '@/lib/format';
import { useAction } from '@/lib/useAction';
import BloodTypeBadge, { BloodType } from '../BloodTypeBadge/BloodTypeBadge';
import Button from '../Button/Button';
import styles from './DonorQRCard.module.css';

interface DonorQRCardProps {
  code: string;
  name: string;
  bloodType: BloodType;
  since?: string;
  donations?: number;
  confirmed?: boolean;
  className?: string;
}

export default function DonorQRCard({ code, name, bloodType, since, donations = 0, confirmed = false, className = '' }: DonorQRCardProps) {
  const tilt = useCardTilt(6);
  const { busy, error, run } = useAction();
  const [link, setLink] = useState('');
  useEffect(() => setLink(`${location.origin}${process.env.NEXT_PUBLIC_BASE_PATH}/verify/?card=${encodeURIComponent(code)}`), [code]);

  const download = () => run(async () => {
    const node = tilt.ref.current!;
    node.style.transform = '';
    const { default: html2canvas } = await import('html2canvas');
    const canvas = await html2canvas(node, { backgroundColor: null, scale: 3 });
    const a = document.createElement('a');
    a.download = 'bloodbridge-donor-card.png';
    a.href = canvas.toDataURL('image/png');
    a.click();
  });

  return (
    <div className={`${styles.cardContainer} ${className}`}>
      <div ref={tilt.ref} onMouseMove={tilt.onMouseMove} onMouseLeave={tilt.onMouseLeave} className={`${styles.card} tilt-card`}>
        <div className={styles.cardStripe} />
        <span className={styles.watermark} aria-hidden="true">{nice(bloodType)}</span>
        <div className={styles.contentLayer}>
          <div className={styles.topRow}>
            <div className={styles.logoArea}>
              <svg className={styles.logoIcon} width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z" /></svg>
              <span className={styles.logoText}><span className={styles.logoTextItalic}>Blood</span>Bridge</span>
            </div>
            <BloodTypeBadge type={bloodType} size="sm" />
          </div>
          <div className={styles.centerRow}>
            <div className={styles.leftDetails}>
              <span className={styles.name}>{name}</span>
              <span className={confirmed ? styles.verifiedLabel : styles.statsLabel}>{confirmed ? '✓ Confirmed by staff' : 'Registered donor'}</span>
              <span className={styles.statsLabel}>{plural(donations, 'donation')}</span>
            </div>
            <div className={styles.rightDetails}>
              <div className={styles.qrWrapper}>{link && <QRCodeSVG value={link} size={72} bgColor="transparent" fgColor="#F4F0EC" level="M" title="Scan to check this card" />}</div>
              <span className={styles.serial}>BB-{code.replace(/[^A-Za-z0-9]/g, '').slice(-6).toUpperCase()}</span>
            </div>
          </div>
          <div className={styles.bottomRow}>
            <span className={styles.validThru}>{since ? `DONOR SINCE ${day(since)}` : ''}</span>
            <span className={styles.bloodTypeLabel}>Blood group {nice(bloodType)}</span>
          </div>
        </div>
      </div>
      <Button variant="secondary" size="md" className={styles.downloadBtn} loading={busy} onClick={() => void download()}>Download Card</Button>
      {error && <p role="alert" style={{ color: 'var(--crimson-text)', fontSize: 'var(--text-small)' }}>The picture could not be made. Try another browser.</p>}
    </div>
  );
}
