import React from 'react';
import styles from './IconButton.module.css';

type Props = Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'aria-label'> & { label: string; ref?: React.Ref<HTMLButtonElement>; framed?: boolean };

/** A square button that holds one picture, so it always has a name. */
export default function IconButton({ label, framed = false, className = '', children, ...rest }: Props) {
  return <button type="button" {...rest} aria-label={label} className={`${styles.button} ${framed ? styles.framed : ''} ${className}`}>{children}</button>;
}
