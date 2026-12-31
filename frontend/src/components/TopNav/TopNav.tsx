'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { flushSync } from 'react-dom';
import * as m from 'motion/react-m';
import { useSession } from '@/lib/session';
import Button from '../Button/Button';
import Logo from '../Logo/Logo';
import { here, initials, MAIN, MORE, SIDEBAR } from './links';
import styles from './TopNav.module.css';

const SLIDE = { type: 'spring', duration: 0.38, bounce: 0.14 } as const;
const Line = () => <m.span layoutId="nav-line" className={styles.line} transition={SLIDE} aria-hidden="true" />;

/** Slides away while someone reads on and comes back when they turn round. Never while the keyboard is in it, a menu is open, or a banner hangs from it. */
function useScroll(header: React.RefObject<HTMLElement | null>, pinned: boolean) {
  const [solid, setSolid] = useState(false);
  const [away, setAway] = useState(false);
  useEffect(() => {
    let last = scrollY;
    const move = () => {
      const y = Math.max(0, scrollY), by = y - last;
      setSolid(y > 8);
      if (pinned || header.current?.contains(document.activeElement) || document.querySelector('[data-banner]')) setAway(false);
      else if (Math.abs(by) > 6) setAway(by > 0 && y > 120);
      if (Math.abs(by) > 6 || y < 120) last = y;
    };
    move();
    addEventListener('scroll', move, { passive: true });
    return () => removeEventListener('scroll', move);
  }, [header, pinned]);
  useEffect(() => { document.documentElement.dataset.nav = away ? 'away' : ''; return () => { delete document.documentElement.dataset.nav; }; }, [away]);
  return { solid, away, back: () => setAway(false) };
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
        More<svg className={styles.caret} width="10" height="6" viewBox="0 0 10 6" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m1 1 4 4 4-4" /></svg>
        {line && <Line />}
      </button>
      <div id="more" className={styles.sheet} data-open={open || undefined}>
        <ul>
          {MORE.map((l) => <li key={l.path}><Link href={l.path} className={styles.sheetLink} aria-current={path === l.path ? 'page' : undefined} onClick={() => setOpen(false)}><strong>{l.label}</strong><small>{l.note}</small></Link></li>)}
        </ul>
      </div>
    </div>
  );
}

export default function TopNav() {
  const path = here(usePathname());
  const { me, signOut } = useSession();
  // Remembering the page they were opened on closes both menus by themselves when the page changes.
  const [openOn, setOpenOn] = useState<string>();
  const [moreOn, setMoreOn] = useState<string>();
  const open = openOn === path, more = moreOn === path;
  const setOpen = (on: boolean) => setOpenOn(on ? path : undefined);
  const setMore = React.useCallback((on: boolean) => setMoreOn(on ? path : undefined), [path]);
  const [over, setOver] = useState<string>();
  const header = useRef<HTMLElement>(null), menuButton = useRef<HTMLButtonElement>(null), drawer = useRef<HTMLDivElement>(null);
  const { solid, away, back } = useScroll(header, open || more);

  useEffect(() => {
    if (!open) return;
    drawer.current?.querySelector<HTMLElement>('a')?.focus();
    document.body.style.overflow = 'hidden';
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpenOn(undefined); menuButton.current?.focus(); } };
    document.addEventListener('keydown', key);
    return () => { document.body.style.overflow = ''; document.removeEventListener('keydown', key); };
  }, [open]);

  const active = path.startsWith('/dashboard') ? '/dashboard' : MORE.some((l) => l.path === path) ? 'more' : path;
  const line = over ?? active;
  // Until we know who this is, the Dashboard link is shown only in a browser that holds a session.
  const main = [...(me === null ? [] : [{ label: 'Dashboard', path: '/dashboard' }]), ...MAIN];
  const drawerLinks = [{ label: 'Home', path: '/' }, ...(me ? SIDEBAR[me.role].flatMap((g) => g.links) : []), ...MAIN, ...MORE]
    .filter((l, i, all) => all.findIndex((x) => x.path === l.path) === i)
    .map((l) => ({ path: l.path, label: l.path === '/emergency' ? 'Open requests' : l.label }));
  const action = me?.role === 'hospital' ? { label: 'Emergency request', path: '/dashboard/hospital/submit-request' } : { label: 'Open requests', path: me?.role === 'donor' ? '/dashboard/donor#requests' : '/emergency' };

  return (
    <>
      <header ref={header} className={styles.nav} data-solid={solid || path !== '/' || undefined} data-away={away || undefined} onFocus={back}>
        <m.div layoutRoot className={styles.container}>
          <Link href="/" className={styles.logo}><Logo intro /></Link>
          <nav className={styles.menu} aria-label="Main" onPointerLeave={() => setOver(undefined)} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOver(undefined); }}>
            {main.map((l) => (
              <Link key={l.path} href={l.path} className={`${styles.link} ${me === undefined && l.path === '/dashboard' ? styles.member : ''}`} aria-current={active === l.path ? 'page' : undefined}
                onPointerEnter={(e) => e.pointerType === 'mouse' && setOver(l.path)} onFocus={() => setOver(l.path)}>
                {l.label}{line === l.path && <Line />}
              </Link>
            ))}
            <More path={path} line={line === 'more'} over={() => setOver('more')} open={more} setOpen={setMore} />
          </nav>
          <div className={styles.actions}>
            {me ? <>
              <Button size="sm" href={action.path} className={styles.wide}>{action.label}</Button>
              <Link href="/dashboard/settings" className={styles.avatar}><span aria-hidden="true">{initials(me.name)}</span><span className="sr">Settings for {me.name}</span></Link>
            </> : me === null ? <>
              <Link href="/login" className={`${styles.signIn} ${styles.wide}`}>Sign in</Link>
              <Button size="sm" href="/register">Register</Button>
            </> : <span className={styles.unknown} aria-hidden="true"><i /><i /></span>}
            <button ref={menuButton} type="button" className={styles.hamburger} onClick={() => setOpen(!open)} aria-label={open ? 'Close menu' : 'Open menu'} aria-expanded={open} aria-controls="menu">
              <span /><span /><span />
            </button>
          </div>
        </m.div>
      </header>
      <div className={styles.scrim} data-open={open || undefined} onClick={() => setOpen(false)} />
      <div id="menu" ref={drawer} className={styles.drawer} data-open={open || undefined} inert={!open}>
        <nav aria-label="Menu" onClick={(e) => { if ((e.target as HTMLElement).closest('a')) setOpen(false); }}>
          {[...drawerLinks, ...(me === null ? [{ label: 'Sign in', path: '/login' }] : [])].map((l, i) => <Link key={l.path} href={l.path} className={styles.drawerLink} style={{ '--i': i } as React.CSSProperties} aria-current={path === l.path ? 'page' : undefined}>{l.label}</Link>)}
        </nav>
        {me && <button type="button" className={styles.signOut} onClick={() => { setOpen(false); void signOut(); }}>Sign out</button>}
      </div>
    </>
  );
}
