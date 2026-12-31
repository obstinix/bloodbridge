'use client';

import React from 'react';
import Link from 'next/link';
import styles from './Button.module.css';

interface ButtonProps {
  /** `link` reads as part of the text. Every other kind is a capsule. */
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'outline' | 'link';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  type?: 'button' | 'submit' | 'reset';
  /** Makes it a link that looks like a button. */
  href?: string;
  /** An arrow after the words, for going somewhere else. */
  arrow?: boolean;
  /** Leans a few pixels towards the mouse. Only for the large buttons of the landing page. */
  magnetic?: boolean;
  autoFocus?: boolean;
  children: React.ReactNode;
  className?: string;
  fullWidth?: boolean;
  'aria-label'?: string;
  'aria-expanded'?: boolean;
}

const PULL = 6;

/** The light inside the glass goes to where the pointer is. */
const enter = (e: React.PointerEvent<HTMLElement>) => {
  const box = e.currentTarget.getBoundingClientRect();
  e.currentTarget.style.setProperty('--px', `${Math.round(((e.clientX - box.left) / box.width) * 100)}%`);
};
const pull = (e: React.PointerEvent<HTMLElement>) => {
  if (e.pointerType !== 'mouse' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const el = e.currentTarget, box = el.getBoundingClientRect();
  el.style.translate = `${(((e.clientX - box.left) / box.width) * 2 - 1) * PULL}px ${(((e.clientY - box.top) / box.height) * 2 - 1) * PULL}px`;
};
const release = (e: React.PointerEvent<HTMLElement>) => { e.currentTarget.style.translate = ''; };

export default function Button({ variant = 'primary', size = 'md', loading = false, disabled = false, onClick, type = 'button', href, arrow = false, magnetic = false, autoFocus, children, className = '', fullWidth = false, ...aria }: ButtonProps) {
  const shared = {
    className: [styles.btn, styles[variant], variant === 'link' ? '' : styles[size], fullWidth ? styles.fullWidth : '', magnetic ? styles.magnetic : '', className].filter(Boolean).join(' '),
    onClick, onPointerMove: magnetic ? (e: React.PointerEvent<HTMLElement>) => { enter(e); pull(e); } : enter, ...(magnetic ? { onPointerLeave: release } : {}), ...aria,
  };
  const inside = <><span className={styles.words}>{children}</span>{arrow && <svg className={styles.arrow} width="16" height="10" viewBox="0 0 16 10" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M1 5h14M11 1l4 4-4 4" /></svg>}</>;
  if (href) return <Link href={href} {...shared}>{inside}</Link>;
  return (
    <button type={type} {...shared} disabled={disabled || loading} aria-busy={loading || undefined} autoFocus={autoFocus}>
      {loading ? <><span className={styles.loader} /><span className="sr">Please wait</span></> : inside}
    </button>
  );
}
