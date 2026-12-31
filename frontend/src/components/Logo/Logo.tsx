'use client';

import React, { useEffect, useState } from 'react';
import styles from './Logo.module.css';

const SEEN = 'bloodbridge.logo';

/** A red cell, seen a little from the side: the disc, and the dimple that makes it a red cell. */
export const CELL = 'M58.488 17.916A30 25.500 -28 1 0 5.512 46.084A30 25.500 -28 1 0 58.488 17.916ZM45.602 21.370A17 10.500 -28 1 0 15.582 37.332A17 10.500 -28 1 0 45.602 21.370Z';
/** A plain drop, standing on 32, 53.6 of its 64 by 64 field. For places on a map or a scale, not for the logo. */
export const DROP = 'M32 43.500 37.400 51.300A6.500 6.500 0 1 1 26.600 51.300Z';

interface LogoProps {
  /** `mark` is the cell alone. `full` adds the name. */
  variant?: 'mark' | 'full';
  /** Height of the mark in pixels. The name scales with it. */
  size?: number;
  /** Takes the colour of the text around it instead of crimson. */
  mono?: boolean;
  /** Lets the cell turn into place the first time it is seen in a session. */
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
  // The colour is written out, not taken from the styles, so a certificate saved as a picture keeps it.
  return (
    <span className={`${styles.logo} ${mono ? styles.mono : ''} ${className}`} data-logo={falling ? 'turning' : ''} style={{ '--mark': `${size}px` } as React.CSSProperties}>
      <svg className={styles.mark} viewBox="0 0 64 64" fill={mono ? 'currentColor' : '#C41E3A'} aria-hidden="true">
        <path fillRule="evenodd" d={CELL} />
      </svg>
      {variant === 'full' && <span className={styles.word}>BloodBridge</span>}
    </span>
  );
}
