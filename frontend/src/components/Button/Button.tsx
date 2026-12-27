import React from 'react';
import Link from 'next/link';
import styles from './Button.module.css';

interface ButtonProps {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'outline';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  type?: 'button' | 'submit' | 'reset';
  /** Makes it a link that looks like a button. */
  href?: string;
  autoFocus?: boolean;
  children: React.ReactNode;
  className?: string;
  fullWidth?: boolean;
}

export default function Button({ variant = 'primary', size = 'md', loading = false, disabled = false, onClick, type = 'button', href, autoFocus, children, className = '', fullWidth = false }: ButtonProps) {
  const classes = [styles.btn, styles[variant], styles[size], fullWidth ? styles.fullWidth : '', className].filter(Boolean).join(' ');
  if (href) return <Link href={href} className={classes} onClick={onClick}>{children}</Link>;
  return (
    <button type={type} className={classes} onClick={onClick} disabled={disabled || loading} aria-busy={loading || undefined} autoFocus={autoFocus}>
      {loading ? <><span className={styles.loader} /><span className="sr">Please wait</span></> : children}
    </button>
  );
}
