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
/** Pages with the top bar only. */
const OPEN = ['/', '/verify'];
const useLayout = typeof window === 'undefined' ? useEffect : useLayoutEffect;

/** The top bar and the sidebar. They live above the pages, so they stay in place while pages change. */
export default function AppShell({ children }: { children: React.ReactNode }) {
  const path = here(usePathname());
  const { me } = useSession();
  const bare = BARE.includes(path), side = !bare && !OPEN.includes(path) && me !== null;
  useLayout(() => {
    const member = me === undefined ? !!token.get() : !!me;
    if (member) document.documentElement.dataset.member = ''; else delete document.documentElement.dataset.member;
  }, [me]);
  return (
    <div className={bare ? undefined : styles.frame} data-side={side || undefined}>
      {!bare && <TopNav />}
      {side && <DashboardSidebar me={me} />}
      {children}
    </div>
  );
}
