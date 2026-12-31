'use client';

import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Ellipsis, LogOut, PanelLeftClose, PanelLeftOpen, Search } from 'lucide-react';
import * as m from 'motion/react-m';
import type { Me } from '@/lib/api';
import { useSession } from '@/lib/session';
import { COLLAPSED, COMPACT, ROOMY } from '../AppShell/rail';
import IconButton from '../IconButton/IconButton';
import Logo from '../Logo/Logo';
import Sheet from '../Sheet/Sheet';
import { here, initials, places } from '../TopNav/links';
import styles from './DashboardSidebar.module.css';

const useLayout = typeof window === 'undefined' ? useEffect : useLayoutEffect;
const SLIDE = { type: 'spring', duration: 0.55, bounce: 0.28 } as const;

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
    setTimeout(() => delete root.dataset.sliding, 560);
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

const plain = (s: string) => s.toLowerCase();

/** The one way round for members: every page, a search, and who they are. On a phone it becomes a tab bar and a sheet. */
export default function DashboardSidebar({ me }: { me?: Me }) {
  const path = here(usePathname()), router = useRouter(), { signOut } = useSession(), { narrow, toggle } = useRail(path), { tip, handlers } = useTips(narrow);
  const [find, setFind] = useState(''), [moreOn, setMoreOn] = useState<string>(), field = useRef<HTMLInputElement>(null);
  // One key brings the search up from anywhere, unless someone is typing
  useEffect(() => { const key = (e: KeyboardEvent) => { if (e.key === '/' && !e.ctrlKey && !e.metaKey && !(e.target as HTMLElement).closest('input, textarea, select, [contenteditable]') && field.current?.offsetParent) { e.preventDefault(); field.current.focus(); } }; addEventListener('keydown', key); return () => removeEventListener('keydown', key); }, []);

  // We know someone is signed in, but not who. The space is kept, and nothing is claimed.
  if (!me) return <div className={`glass ${styles.sidebar} ${styles.waiting}`} aria-hidden="true"><i /><i /><i /><i /><i /></div>;
  const every = places(me.role), words = plain(find.trim()), groups = words ? every.map((g) => ({ ...g, links: g.links.filter((l) => plain(l.label).includes(words)) })).filter((g) => g.links.length) : every;
  const tabs = every.flatMap((g) => g.links).slice(0, 4), first = groups[0]?.links[0];
  const pages = (marker: string, done?: () => void) => groups.map((g) => (
    <div key={g.title} className={styles.group} role="group" aria-label={g.title}>
      <span className={styles.groupTitle} aria-hidden="true">{g.title}</span>
      {g.links.map(({ icon: Icon, label, path: to, move = 'lift' }) => (
        <Link key={to} href={to} data-tip={label} className={styles.item} aria-current={path === to ? 'page' : undefined} onClick={() => { setFind(''); done?.(); }}>
          {path === to && <m.span layoutId={marker} className={styles.marker} transition={SLIDE} />}
          <span className={styles.icon} data-move={move}><Icon size={20} aria-hidden="true" /></span>
          <span className={styles.label}>{label}</span>
        </Link>
      ))}
    </div>
  ));
  const search = (ref?: React.Ref<HTMLInputElement>, done?: () => void) => (
    <form className={styles.search} role="search" onSubmit={(e) => { e.preventDefault(); if (words && first) { router.push(first.path); setFind(''); done?.(); } }}>
      <Search size={18} aria-hidden="true" /><input ref={ref} type="search" value={find} onChange={(e) => setFind(e.target.value)} aria-label="Find a page" placeholder="Find a page" onKeyDown={(e) => { if (e.key === 'Escape') setFind(''); }} />
    </form>
  );

  return (
    <>
      <aside className={`glass ${styles.sidebar}`} data-bend aria-label="Dashboard" {...handlers}>
        <div className={styles.head}>
          <Link href="/" className={styles.home} data-tip="Home" aria-label="BloodBridge, home"><Logo size={26} variant={narrow ? 'mark' : 'full'} /></Link>
          <IconButton className={styles.toggle} label={narrow ? 'Expand sidebar' : 'Collapse sidebar'} aria-expanded={!narrow} onClick={toggle} data-tip="Expand">{narrow ? <PanelLeftOpen size={18} aria-hidden="true" /> : <PanelLeftClose size={18} aria-hidden="true" />}</IconButton>
        </div>
        {!narrow && search(field)}
        <m.div className={styles.scroll} layoutScroll data-lenis-prevent>
          <nav aria-label="Dashboard pages">{pages('side-line')}{words && !groups.length && <p className={styles.none}>No page has that name.</p>}</nav>
        </m.div>
        <div className={styles.person}>
          <Link href="/dashboard/settings" className={styles.avatar} data-tip={me.name}><span aria-hidden="true">{initials(me.name)}</span><span className="sr">Settings for {me.name}</span></Link>
          <div className={styles.meta}><span className={styles.name} title={me.name}>{me.name}</span><span className={styles.role}>{me.role}</span></div>
          <IconButton label="Sign out" className={styles.leave} data-tip="Sign out" onClick={() => void signOut()}><LogOut size={18} aria-hidden="true" /></IconButton>
        </div>
      </aside>
      {tip && <div className={styles.tip} style={{ top: tip.y }} role="presentation" data-side-tip>{tip.text}</div>}
      <nav className={`glass ${styles.tabs}`} data-bend aria-label="Dashboard tabs">
        {tabs.map(({ icon: Icon, label, short, path: to }) => (
          <Link key={to} href={to} aria-current={path === to ? 'page' : undefined}>
            {path === to && <m.span layoutId="tab-line" className={styles.tabLine} transition={SLIDE} />}<Icon size={21} aria-hidden="true" /><span>{short ?? label}</span>
          </Link>
        ))}
        <button type="button" aria-expanded={moreOn === path} aria-controls="everything" onClick={() => setMoreOn(path)}><Ellipsis size={21} aria-hidden="true" /><span>More</span></button>
      </nav>
      <Sheet id="everything" label="All pages" open={moreOn === path} onClose={() => { setMoreOn(undefined); setFind(''); }}>
        {search(undefined, () => setMoreOn(undefined))}
        <nav aria-label="All pages">{pages('sheet-line', () => setMoreOn(undefined))}</nav>
        <button type="button" className={styles.item} onClick={() => { setMoreOn(undefined); void signOut(); }}><span className={styles.icon}><LogOut size={20} aria-hidden="true" /></span><span className={styles.label}>Sign out</span></button>
      </Sheet>
    </>
  );
}
