'use client';

import React, { useId } from 'react';
import * as m from 'motion/react-m';
import type { Group } from '@/lib/api';
import { GROUPS, nice, spoken } from '@/lib/format';
import styles from './Chip.module.css';

type Props = Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'type'> & {
  selected?: boolean;
  /** `box` for one value among many, `text` for the quiet filters above a list. */
  look?: 'box' | 'text';
  /** Colour of the edge and the tint while selected. Crimson unless said otherwise. */
  tone?: string;
  mono?: boolean;
  ref?: React.Ref<HTMLButtonElement>;
};

/** A small button that is on or off. */
export default function Chip({ selected, look = 'box', tone, mono = false, className = '', style, children, ...rest }: Props) {
  return <button type="button" aria-pressed={selected} {...rest} className={`${styles.chip} ${styles[look]} ${mono ? styles.mono : ''} ${className}`} style={tone ? { ...style, '--tone': tone } as React.CSSProperties : style}>{children}</button>;
}

/** One of several. The mark slides from the old answer to the new one. */
export function Choices<T extends string>({ label, labelledby, options, value, onChange, look = 'text', tones, className = '' }: { label?: string; labelledby?: string; options: readonly (readonly [T, string])[]; value: T; onChange: (value: T) => void; look?: 'box' | 'text'; tones?: Partial<Record<T, string>>; className?: string }) {
  const id = useId();
  return (
    <div className={`${styles.choices} ${look === 'box' ? styles.boxRow : styles.textRow} ${className}`} role="group" aria-label={label} aria-labelledby={labelledby}>
      {options.map(([key, text]) => (
        <Chip key={key} look={look} selected={value === key} tone={tones?.[key]} onClick={() => onChange(key)}>
          {value === key && <m.span layoutId={id} className={look === 'text' ? styles.line : styles.ground} transition={{ type: 'spring', duration: 0.32, bounce: 0.1 }} aria-hidden="true" />}
          <span className={styles.words}>{text}</span>
        </Chip>
      ))}
    </div>
  );
}

/** The eight blood groups. Choosing the chosen one again clears it, where that is allowed. */
export function GroupChips({ label, labelledby, describedby, selected, onChoose, disabled, invalid, className = '' }: { label?: string; labelledby?: string; describedby?: string; selected: Group | undefined | readonly Group[]; onChoose: (g: Group) => void; disabled?: boolean; invalid?: boolean; className?: string }) {
  const on = (g: Group) => (Array.isArray(selected) ? selected.includes(g) : selected === g);
  return (
    <div className={`${styles.groups} ${className}`} role="group" aria-label={label} aria-labelledby={labelledby} aria-describedby={describedby}>
      {GROUPS.map((g, i) => <Chip key={g} mono selected={on(g)} disabled={disabled} aria-label={spoken(g)} aria-invalid={(invalid && i === 0) || undefined} onClick={() => onChoose(g)}>{nice(g)}</Chip>)}
    </div>
  );
}
