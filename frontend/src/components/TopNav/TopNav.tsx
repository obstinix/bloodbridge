'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { flushSync } from 'react-dom';
import * as m from 'motion/react-m';
import { useSession } from '@/lib/session';
import Button from '../Button/Button';
import Logo from '../Logo/Logo';
import Sheet from '../Sheet/Sheet';
import { here, initials, MAIN, MORE, SIDEBAR } from './links';
import styles from './TopNav.module.css';

const SLIDE = { type: 'spring', duration: 0.5, bounce: 0.26 } as const;
const Line = () => <m.span layoutId="nav-line" className={styles.line} transition={SLIDE} aria-hidden="true" />;

/** The capsule draws itself together while someone reads on, and opens again when they turn round or reach for it. */
function useSmall() {
  const [small, setSmall] = useState(false);
  useEffect(() => {
    let last = scrollY;
    const move = () => { const y = Math.max(0, scrollY), by = y - last; if (y < 60) setSmall(false); else if (Math.abs(by) > 8) setSmall(by > 0); if (Math.abs(by) > 8 || y < 60) last = y; };
    move(); addEventListener('scroll', move, { passive: true }); return () => removeEventListener('scroll', move);
  }, []);
  return small;
}

/** Three quieter pages behind one word. It opens when pointed at or pressed, and the arrow keys move through it. */
function More({ path, line, over, open, setOpen }: { path: string; line: boolean; over: () => void; open: boolean; setOpen: (on: boolean) => void }) {
  const box = useRef<HTMLDivElement>(null), button = useRef<HTMLButtonElement>(null);
  const timer = useRef(0), hovered = useRef(false), inside = useRef(false);
  const links = () => [...box.current!.querySelectorAll<HTMLElement>('a')];
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open, setOpen]);
  useEffect(() => () => clearTimeout(timer.current), []);

  const key = (e: React.KeyboardEvent) => {
    const all = links(), at = all.indexOf(document.activeElement as HTMLElement);
    if (e.key === 'Escape' && open) { e.preventDefault(); setOpen(false); button.current?.focus(); return; }
    const to = e.key === 'ArrowDown' ? at + 1 : e.key === 'ArrowUp' ? (at < 0 ? all.length : at) - 1 : at >= 0 && e.key === 'Home' ? 0 : at >= 0 && e.key === 'End' ? all.length - 1 : undefined;
    if (to === undefined) return;
    e.preventDefault();
    flushSync(() => setOpen(true)); // the list can not take the focus until it is shown
    all[(to + all.length) % all.length].focus();
  };
  return (
    <div ref={box} className={styles.more} onKeyDown={key}
      // The browser also says "enter" when the page changes beneath a mouse at rest. Only a mouse that moves opens this.
      onPointerMove={(e) => { if (e.pointerType !== 'mouse' || inside.current) return; inside.current = true; over(); clearTimeout(timer.current); hovered.current = !open; setOpen(true); }}
      onPointerLeave={(e) => { inside.current = false; if (e.pointerType === 'mouse') timer.current = window.setTimeout(() => { if (!box.current?.contains(document.activeElement)) setOpen(false); }, 160); }}
      onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}>
      {/* The first press after pointing keeps it open rather than closing what has just appeared. */}
      <button ref={button} type="button" className={styles.link} aria-expanded={open} aria-controls="more" data-here={MORE.some((l) => l.path === path) || undefined} onFocus={over}
        onClick={() => { if (hovered.current) hovered.current = false; else setOpen(!open); }}>
        {line && <Line />}<span>More</span><svg className={styles.caret} width="10" height="6" viewBox="0 0 10 6" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m1 1 4 4 4-4" /></svg>
      </button>
      <div id="more" className={styles.sheet} data-open={open || undefined}>
        <ul>
          {MORE.map((l) => <li key={l.path}><Link href={l.path} className={styles.sheetLink} aria-current={path === l.path ? 'page' : undefined} onClick={() => setOpen(false)}><strong>{l.label}</strong><small>{l.note}</small></Link></li>)}
        </ul>
      </div>
    </div>
  );
}

/** The way round for visitors: one glass capsule. Members have the sidebar, so on their pages this is not shown. */
export default function TopNav() {
  const path = here(usePathname()), { me, signOut } = useSession();
  // Remembering the page they were opened on closes both menus by themselves when the page changes.
  const [openOn, setOpenOn] = useState<string>(), [moreOn, setMoreOn] = useState<string>(), open = openOn === path, more = moreOn === path;
  const setMore = React.useCallback((on: boolean) => setMoreOn(on ? path : undefined), [path]), [over, setOver] = useState<string>(), small = useSmall();
  const active = path.startsWith('/dashboard') ? '/dashboard' : MORE.some((l) => l.path === path) ? 'more' : path, line = over ?? active;
  // Until we know who this is, the Dashboard link is shown only in a browser that holds a session.
  const main = [...(me === null ? [] : [{ label: 'Dashboard', path: '/dashboard' }]), ...MAIN];
  const all = [{ label: 'Home', path: '/' }, ...(me ? SIDEBAR[me.role].flatMap((g) => g.links) : []), ...MAIN, ...MORE].filter((l, i, xs) => xs.findIndex((x) => x.path === l.path) === i).map((l) => ({ path: l.path, label: l.path === '/emergency' ? 'Open requests' : l.label }));

  return (
    <>
      <header className={styles.nav}>
        <m.div layoutRoot className={`glass ${styles.capsule}`} data-bend data-small={(small && !more && !open) || undefined}>
          <Link href="/" className={styles.logo}><Logo intro /></Link>
          <nav className={styles.menu} aria-label="Main" onPointerLeave={() => setOver(undefined)} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOver(undefined); }}>
            {main.map((l) => (
              <Link key={l.path} href={l.path} className={`${styles.link} ${me === undefined && l.path === '/dashboard' ? styles.member : ''}`} aria-current={active === l.path ? 'page' : undefined}
                onPointerEnter={(e) => e.pointerType === 'mouse' && setOver(l.path)} onFocus={() => setOver(l.path)}>
                {line === l.path && <Line />}<span>{l.label}</span>
              </Link>
            ))}
            <More path={path} line={line === 'more'} over={() => setOver('more')} open={more} setOpen={setMore} />
          </nav>
          <div className={styles.actions}>
            {me ? <Link href="/dashboard/settings" className={styles.avatar}><span aria-hidden="true">{initials(me.name)}</span><span className="sr">Settings for {me.name}</span></Link>
              : me === null ? <>
                <Link href="/login" className={`${styles.link} ${styles.wide}`}><span>Sign in</span></Link>
                <Button size="sm" href="/register">Register</Button>
              </> : <span className={styles.unknown} aria-hidden="true"><i /></span>}
            <button type="button" className={styles.hamburger} onClick={() => setOpenOn(open ? undefined : path)} aria-label={open ? 'Close menu' : 'Open menu'} aria-expanded={open} aria-controls="menu"><span /><span /></button>
          </div>
        </m.div>
      </header>
      <Sheet id="menu" label="Menu" open={open} onClose={() => setOpenOn(undefined)}>
        <nav className={styles.list} aria-label="All pages" onClick={(e) => { if ((e.target as HTMLElement).closest('a')) setOpenOn(undefined); }}>
          {[...all, ...(me === null ? [{ label: 'Sign in', path: '/login' }, { label: 'Become a donor', path: '/register' }] : [])].map((l) => <Link key={l.path} href={l.path} aria-current={path === l.path ? 'page' : undefined}>{l.label}</Link>)}
          {me && <button type="button" onClick={() => { setOpenOn(undefined); void signOut(); }}>Sign out</button>}
        </nav>
      </Sheet>
    </>
  );
}
