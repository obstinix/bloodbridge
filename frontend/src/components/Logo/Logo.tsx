'use client';

import React, { useEffect, useState } from 'react';
import styles from './Logo.module.css';

const SEEN = 'bloodbridge.logo';

/** A drop whose base is a bridge arch, with a new drop passing beneath it. One donation carries another life across. */
export const ARCH = 'M32 2 49.400 24.600A22 22 0 0 1 46 55V54A14 14 0 0 0 18 54V55A22 22 0 0 1 14.600 24.600Z';
export const DROP = 'M32 43.500 37.400 51.300A6.500 6.500 0 1 1 26.600 51.300Z';

interface LogoProps {
  /** `mark` is the drop and arch alone. `full` adds the name. */
  variant?: 'mark' | 'full';
  /** Height of the mark in pixels. The name scales with it. */
  size?: number;
  /** Takes the colour of the text around it instead of crimson. */
  mono?: boolean;
  /** Lets the small drop fall into place the first time it is seen in a session. */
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
    <span className={`${styles.logo} ${mono ? styles.mono : ''} ${className}`} data-logo={falling ? 'falling' : ''} style={{ '--mark': `${size}px` } as React.CSSProperties}>
      <svg className={styles.mark} viewBox="0 0 64 64" fill={mono ? 'currentColor' : '#C41E3A'} aria-hidden="true">
        <path d={ARCH} />
        <path className={styles.drop} d={DROP} />
      </svg>
      {variant === 'full' && <span className={styles.word}><i>Blood</i><b>Bridge</b></span>}
    </span>
  );
}
