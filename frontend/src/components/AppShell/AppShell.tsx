'use client';

import React, { useEffect, useLayoutEffect } from 'react';
import { usePathname } from 'next/navigation';
import { token } from '@/lib/api';
import { useSession } from '@/lib/session';
import DashboardSidebar from '../DashboardSidebar/DashboardSidebar';
import TopNav from '../TopNav/TopNav';
import { here } from '../TopNav/links';
import styles from './AppShell.module.css';

/** Pages that stand alone: forms with their own panel, the notice for no connection, and the widget on other people's sites. */
const BARE = ['/login', '/register', '/sign-in', '/offline', '/widget/embed'];
/** Pages with the capsule, also for members. */
const OPEN = ['/', '/verify'];
const ground = { backgroundImage: `url(${process.env.NEXT_PUBLIC_BASE_PATH ?? ''}/film/flow.webp)` };
const useLayout = typeof window === 'undefined' ? useEffect : useLayoutEffect;

/** The capsule or the sidebar, and the slow dark blood behind every page. They live above the pages, so they stay in place while pages change. */
export default function AppShell({ children }: { children: React.ReactNode }) {
  const path = here(usePathname());
  const { me } = useSession();
  const bare = BARE.includes(path), side = !bare && !OPEN.includes(path) && me !== null;
  useLayout(() => {
    const member = me === undefined ? !!token.get() : !!me;
    if (member) document.documentElement.dataset.member = ''; else delete document.documentElement.dataset.member;
  }, [me]);
  // One key brings the search of the sidebar up from anywhere, unless someone is typing. It listens here, because this never leaves the page
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.ctrlKey || e.metaKey || (e.target as HTMLElement).closest('input, textarea, select, [contenteditable]')) return;
      const field = [...document.querySelectorAll<HTMLElement>('[data-find]')].find((f) => f.offsetParent); if (field) { e.preventDefault(); field.focus(); }
    };
    addEventListener('keydown', key); return () => removeEventListener('keydown', key);
  }, []);
  return (
    <div className={bare ? undefined : styles.frame} data-side={side || undefined}>
      {path !== '/' && path !== '/widget/embed' && <div className="flow" aria-hidden="true"><i style={ground} /><i style={ground} /></div>}
      {!bare && <TopNav />}
      {side && <DashboardSidebar me={me} />}
      {children}
    </div>
  );
}
