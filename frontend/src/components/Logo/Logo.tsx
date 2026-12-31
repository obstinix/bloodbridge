'use client';

import React, { useEffect, useState } from 'react';
import styles from './Logo.module.css';

const SEEN = 'bloodbridge.logo';

export const CELL = 'M58.488 17.916A30 25.500 -28 1 0 5.512 46.084A30 25.500 -28 1 0 58.488 17.916ZM45.602 21.370A17 10.500 -28 1 0 15.582 37.332A17 10.500 -28 1 0 45.602 21.370Z';
export const DROP = 'M32 43.500 37.400 51.300A6.500 6.500 0 1 1 26.600 51.300Z';

interface LogoProps {
  variant?: 'mark' | 'full';
  size?: number;
  mono?: boolean;
  intro?: boolean;
  className?: string;
}

export default function Logo({ variant = 'full', size = 26, mono = false, intro = false, className = '' }: LogoProps) {
  const [falling, setFalling] = useState(false);
  useEffect(() => {
    if (!intro || sessionStorage.getItem(SEEN)) return;
    sessionStorage.setItem(SEEN, '1');
    setFalling(true);
  }, [intro]);
  return (
    <span className={`${styles.logo} ${mono ? styles.mono : ''} ${className}`} data-logo={falling ? 'turning' : ''} style={{ '--mark': `${size}px` } as React.CSSProperties}>
      <svg className={styles.mark} viewBox="0 0 64 64" fill={mono ? 'currentColor' : '#C41E3A'} aria-hidden="true">
        <path fillRule="evenodd" d={CELL} />
      </svg>
      {variant === 'full' && <span className={styles.word}>BloodBridge</span>}
    </span>
  );
}
