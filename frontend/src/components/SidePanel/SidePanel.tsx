'use client';

import React, { useId, useState } from 'react';
import { PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import IconButton from '../IconButton/IconButton';
import styles from './SidePanel.module.css';

/** The panel on the left of the Map and the Guide: one inset, one header, one scrolling part, and a button that folds it away. */
export default function SidePanel({ title, level = 2, label, className = '', children }: { title: string; level?: 1 | 2; label: string; className?: string; children: React.ReactNode }) {
  const [folded, setFolded] = useState(false);
  const id = useId();
  const Heading = level === 1 ? 'h1' : 'h2';
  return (
    <section className={`glass ${styles.panel} ${className}`} data-folded={folded || undefined} aria-label={label}>
      <header className={styles.header}>
        <Heading className={styles.title}>{title}</Heading>
        <IconButton label={folded ? `Show ${label.toLowerCase()}` : `Hide ${label.toLowerCase()}`} aria-expanded={!folded} aria-controls={id} onClick={() => setFolded(!folded)}>
          {folded ? <PanelLeftOpen size={18} aria-hidden="true" /> : <PanelLeftClose size={18} aria-hidden="true" />}
        </IconButton>
      </header>
      <div id={id} className={styles.body} data-lenis-prevent hidden={folded}>{children}</div>
    </section>
  );
}
