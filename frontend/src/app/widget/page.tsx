'use client';

import React, { useEffect, useState } from 'react';
import TopNav from '@/components/TopNav/TopNav';
import Footer from '@/components/Footer/Footer';
import Button from '@/components/Button/Button';
import type { Group } from '@/lib/api';
import { GROUPS, nice, spoken } from '@/lib/format';
import styles from './widget.module.css';

export default function WidgetPage() {
  const [types, setTypes] = useState<Group[]>(GROUPS);
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const [base, setBase] = useState('');
  const [copied, setCopied] = useState<boolean>();
  useEffect(() => setBase(`${location.origin}${process.env.NEXT_PUBLIC_BASE_PATH}`), []);
  const toggle = (t: Group) => setTypes((old) => (!old.includes(t) ? GROUPS.filter((g) => old.includes(g) || g === t) : old.length > 1 ? old.filter((g) => g !== t) : old));

  const height = 92 + types.length * 34;
  const src = `${base}/widget/embed/?theme=${theme}${types.length < 8 ? `&types=${types.map(encodeURIComponent).join(',')}` : ''}`;
  const code = `<iframe src="${src}"\n        title="BloodBridge blood stock" width="400" height="${height}"\n        style="border: 0; border-radius: 8px; max-width: 100%"></iframe>`;
  const copy = async () => { try { await navigator.clipboard.writeText(code); setCopied(true); } catch { setCopied(false); } setTimeout(() => setCopied(undefined), 2500); };

  return (
    <>
      <TopNav />
      <main id="main" tabIndex={-1} className={styles.page}>
        <div className={styles.container}>
          <div className={styles.header}><h1 className={styles.title}>Embed the Stock Widget</h1><p className={styles.subtitle}>Show the blood bank&apos;s current stock on another website. It refreshes by itself and contains no personal data.</p></div>
          <div className={styles.layout}>
            <section className={styles.configCard} aria-label="Options">
              <fieldset className={styles.controlGroup}><legend className={styles.label}>Blood Types</legend>
                <div className={styles.checkboxList}>{GROUPS.map((t) => <label key={t} className={styles.checkboxLabel}><input type="checkbox" checked={types.includes(t)} onChange={() => toggle(t)} aria-label={spoken(t)} />{nice(t)}</label>)}</div>
              </fieldset>
              <div className={styles.controlGroup}><label className={styles.label} htmlFor="theme">Theme</label>
                <select id="theme" className={styles.select} value={theme} onChange={(e) => setTheme(e.target.value as 'dark' | 'light')}><option value="dark">Dark</option><option value="light">Light</option></select></div>
              <div className={styles.controlGroup}><label className={styles.label} htmlFor="code">Embed Code</label><textarea id="code" className={styles.codeArea} readOnly value={base ? code : ''} onFocus={(e) => e.target.select()} /></div>
              <Button fullWidth onClick={() => void copy()}>{copied ? 'Copied' : 'Copy Embed Code'}</Button>
              <p role="status" className={styles.subtitle}>{copied === false ? 'Copying was blocked. Select the code above and copy it yourself.' : ''}</p>
            </section>
            <section className={styles.previewSection} aria-label="Preview">
              <h2 className={styles.previewTitle}>Preview (400 × {height})</h2>
              <div className={styles.iframeWrapper}>{base && <iframe src={src} width="400" height={height} title="Preview of the stock widget" style={{ borderRadius: 8, border: 0, maxWidth: '100%', colorScheme: 'normal' }} />}</div>
            </section>
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}
