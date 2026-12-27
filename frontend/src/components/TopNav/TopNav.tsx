'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useSession } from '@/lib/session';
import Button from '../Button/Button';
import LiveBadge from '../LiveBadge/LiveBadge';
import { here, initials, MEMBER, SIDEBAR, VISITOR } from './links';
import styles from './TopNav.module.css';

export default function TopNav() {
  const path = here(usePathname());
  const { me, signOut } = useSession();
  // Remembering the page it was opened on closes the menu by itself when the page changes.
  const [openOn, setOpenOn] = useState<string>();
  const open = openOn === path;
  const setOpen = (on: boolean) => setOpenOn(on ? path : undefined);
  const menuButton = useRef<HTMLButtonElement>(null);
  const drawer = useRef<HTMLDivElement>(null);
  const links = me ? MEMBER : VISITOR;
  const active = (to: string) => (to === '/dashboard' ? path.startsWith('/dashboard') : path === to);

  useEffect(() => {
    if (!open) return;
    drawer.current?.querySelector<HTMLElement>('a')?.focus();
    document.body.style.overflow = 'hidden';
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpenOn(undefined); menuButton.current?.focus(); } };
    document.addEventListener('keydown', key);
    return () => { document.body.style.overflow = ''; document.removeEventListener('keydown', key); };
  }, [open]);

  const drawerLinks = [{ label: 'Home', path: '/' }, ...(me ? [...SIDEBAR[me.role], ...MEMBER.slice(1)] : [...VISITOR, { label: 'Open Requests', path: '/emergency' }, { label: 'Map', path: '/map' }])]
    .filter((l, i, all) => all.findIndex((x) => x.path === l.path) === i);
  const action = me?.role === 'hospital' ? { label: 'Emergency Request', path: '/dashboard/hospital/submit-request' } : { label: 'Open Requests', path: me?.role === 'donor' ? '/dashboard/donor#requests' : '/emergency' };

  return (
    <>
      <header className={styles.nav}>
        <div className={styles.container}>
          <Link href="/" className={styles.logo}>
            <span className={styles.logoIcon} aria-hidden="true"><svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z" /></svg></span>
            <span className={styles.logoText}><span className={styles.logoTextItalic}>Blood</span>Bridge</span>
          </Link>
          <nav className={styles.centerMenu} aria-label="Main">
            {links.map((l) => <Link key={l.path} href={l.path} className={`${styles.navLink} ${active(l.path) ? styles.activeLink : ''}`} aria-current={active(l.path) ? 'page' : undefined}>{l.label}</Link>)}
          </nav>
          <div className={styles.rightActions}>
            <LiveBadge className={styles.wide} />
            {me ? <>
              <Button size="sm" href={action.path} className={styles.wide}>{action.label}</Button>
              <Link href="/dashboard/settings" className={styles.avatar}><span aria-hidden="true">{initials(me.name)}</span><span className="sr">Settings for {me.name}</span></Link>
            </> : <>
              <Link href="/login" className={`${styles.navLink} ${styles.wide}`}>Sign In</Link>
              <Button size="sm" href="/register">Register</Button>
            </>}
            <button ref={menuButton} className={`${styles.hamburger} ${open ? styles.hamburgerOpen : ''}`} onClick={() => setOpen(!open)} aria-label={open ? 'Close menu' : 'Open menu'} aria-expanded={open} aria-controls="menu">
              <span /><span /><span />
            </button>
          </div>
        </div>
      </header>
      <div className={`${styles.scrim} ${open ? styles.scrimOpen : ''}`} onClick={() => setOpen(false)} />
      <div id="menu" ref={drawer} className={`${styles.mobileDrawer} ${open ? styles.drawerOpen : ''}`} inert={!open}>
        <nav aria-label="Menu" onClick={(e) => { if ((e.target as HTMLElement).closest('a')) setOpen(false); }}>
          {drawerLinks.map((l) => <Link key={l.path} href={l.path} className={`${styles.mobileDrawerLink} ${path === l.path ? styles.drawerActive : ''}`} aria-current={path === l.path ? 'page' : undefined}>{l.label}</Link>)}
          {!me && <Link href="/login" className={styles.mobileDrawerLink}>Sign In</Link>}
        </nav>
        {me && <button className={styles.drawerSignOut} onClick={() => { setOpen(false); void signOut(); }}>Sign out</button>}
        <LiveBadge />
      </div>
    </>
  );
}
