import React from 'react';
import styles from './Switch.module.css';

type Props = Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type' | 'onChange' | 'role'> & { onChange: (on: boolean) => void };

export default function Switch({ onChange, className = '', ...rest }: Props) {
  return <span className={`${styles.switch} ${className}`}><input {...rest} type="checkbox" role="switch" onChange={(e) => onChange(e.target.checked)} /><span className={styles.slider} /></span>;
}
