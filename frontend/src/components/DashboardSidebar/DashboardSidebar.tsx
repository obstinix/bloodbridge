'use client';

import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LogOut, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import * as m from 'motion/react-m';
import type { Activity, Me } from '@/lib/api';
import { ago, describe } from '@/lib/format';
import { useOverview, useSession } from '@/lib/session';
import { COLLAPSED, COMPACT, ROOMY } from '../AppShell/rail';
import IconButton from '../IconButton/IconButton';
import { here, initials, SIDEBAR } from '../TopNav/links';
import styles from './DashboardSidebar.module.css';

const useLayout = typeof window === 'undefined' ? useEffect : useLayoutEffect;
const SLIDE = { type: 'spring', duration: 0.36, bounce: 0.12 } as const;
const about = (a: Activity) => (a.kind === 'request' ? '/emergency' : '/inventory');

/** Wide, or a strip of icons. The choice is remembered, except on pages that need the room themselves. */
function useRail(path: string) {
  const [narrow, setNarrow] = useState(false);
  const compact = COMPACT.includes(path);
  useLayout(() => {
    const fit = () => setNarrow(compact || innerWidth < ROOMY || localStorage.getItem(COLLAPSED) === '1');
    fit();
    addEventListener('resize', fit);
    return () => removeEventListener('resize', fit);
  }, [compact]);
  useLayout(() => { document.documentElement.dataset.rail = narrow ? 'narrow' : 'wide'; }, [narrow]);
  const toggle = () => {
    const root = document.documentElement;
    // Slides only for this click. A permanent transition would also run when the window is resized.
    root.dataset.sliding = '';
    setTimeout(() => delete root.dataset.sliding, 300);
    if (!compact && innerWidth >= ROOMY) localStorage.setItem(COLLAPSED, narrow ? '0' : '1');
    setNarrow(!narrow);
  };
  return { narrow, toggle };
}

/** Names for the icons while the words are hidden. The first waits a moment, the next ones follow at once. */
function useTips(on: boolean) {
  const [tip, setTip] = useState<{ text: string; y: number }>();
  const timer = useRef(0), warm = useRef(0);
  const show = (e: React.SyntheticEvent) => {
    const el = (e.target as Element).closest<HTMLElement>('[data-tip]');
    if (!on || !el) return;
    clearTimeout(timer.current);
    const box = el.getBoundingClientRect(), open = () => { warm.current = Date.now(); setTip({ text: el.dataset.tip!, y: box.top + box.height / 2 }); };
    if (e.type === 'focus' || Date.now() - warm.current < 400 || tip) open(); else timer.current = window.setTimeout(open, 260);
  };
  const hide = () => { clearTimeout(timer.current); if (tip) warm.current = Date.now(); setTip(undefined); };
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => { if (!on) setTip(undefined); }, [on]);
  return { tip, handlers: { onPointerOver: show, onPointerLeave: hide, onFocus: show, onBlur: hide, onClick: hide, onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Escape') hide(); } } };
}

export default function DashboardSidebar({ me }: { me?: Me }) {
  const path = here(usePathname());
  const { signOut } = useSession();
  const { data } = useOverview();
  const { narrow, toggle } = useRail(path);
  const { tip, handlers } = useTips(narrow);

  // We know someone is signed in, but not who. The space is kept, and nothing is claimed.
  if (!me) return <div className={`${styles.sidebar} ${styles.waiting}`} aria-hidden="true"><i /><i /><i /><i /><i /></div>;
  const groups = SIDEBAR[me.role];
  const feed = data?.activity.slice(0, 3) ?? [];
  const tabs = groups.flatMap((g) => g.links).slice(0, 5);

  return (
    <>
      <aside className={styles.sidebar} aria-label="Dashboard" {...handlers}>
        <div className={styles.person}>
          <div className={styles.avatar} aria-hidden="true">{initials(me.name)}</div>
          <div className={styles.meta}><span className={styles.name} title={me.name}>{me.name}</span><span className={styles.role}>{me.role}</span></div>
          <IconButton className={styles.toggle} label={narrow ? 'Expand sidebar' : 'Collapse sidebar'} aria-expanded={!narrow} onClick={toggle} data-tip="Expand">
            {narrow ? <PanelLeftOpen size={18} aria-hidden="true" /> : <PanelLeftClose size={18} aria-hidden="true" />}
          </IconButton>
        </div>
        <m.div className={styles.scroll} layoutScroll>
          <nav aria-label="Dashboard pages">
            {groups.map((g) => (
              <div key={g.title} className={styles.group} role="group" aria-label={g.title}>
                <span className={styles.groupTitle} aria-hidden="true">{g.title}</span>
                {g.links.map(({ icon: Icon, label, path: to, move = 'lift' }) => (
                  <Link key={to} href={to} data-tip={label} className={styles.item} aria-current={path === to ? 'page' : undefined}>
                    {path === to && <m.span layoutId="side-line" className={styles.marker} transition={SLIDE} />}
                    <span className={styles.icon} data-move={move}><Icon size={20} aria-hidden="true" /></span>
                    <span className={styles.label}>{label}</span>
                  </Link>
                ))}
              </div>
            ))}
          </nav>
        </m.div>
        <div className={styles.bottom}>
          {feed.length > 0 && (
            <section className={styles.activity} aria-label="Latest stock and requests">
              <h2 className={styles.groupTitle}>Recent activity</h2>
              {feed.map((a, i) => <Link key={i} href={about(a)} className={styles.event}>{describe(a)}<time dateTime={a.at}>{ago(a.at)}</time></Link>)}
            </section>
          )}
          <button type="button" onClick={() => void signOut()} data-tip="Sign out" className={`${styles.item} ${styles.leave}`}>
            <span className={styles.icon} data-move="out"><LogOut size={20} aria-hidden="true" /></span><span className={styles.label}>Sign out</span>
          </button>
        </div>
      </aside>
      {tip && <div className={styles.tip} style={{ top: tip.y }} role="presentation" data-side-tip>{tip.text}</div>}
      {/* On a phone the sidebar becomes a tab bar. Everything else is in the menu. */}
      <nav className={styles.tabs} aria-label="Dashboard tabs">
        {tabs.map(({ icon: Icon, label, short, path: to }) => (
          <Link key={to} href={to} aria-current={path === to ? 'page' : undefined}>
            {path === to && <m.span layoutId="tab-line" className={styles.tabLine} transition={SLIDE} />}
            <Icon size={20} aria-hidden="true" /><span>{short ?? label}</span>
          </Link>
        ))}
      </nav>
    </>
  );
}
