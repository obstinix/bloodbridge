'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ChevronLeft, ChevronRight, LogOut } from 'lucide-react';
import type { Me } from '@/lib/api';
import { ago, describe } from '@/lib/format';
import { useOverview, useSession } from '@/lib/session';
import { here, initials, SIDEBAR } from '../TopNav/links';
import styles from './DashboardSidebar.module.css';

const SHORT: Record<string, string> = { 'Donate Now': 'Donate', 'My Donor Card': 'Card', 'My History': 'History', 'Submit Request': 'Request', 'Blood Inventory': 'Stock', Inventory: 'Stock', 'Open Requests': 'Requests', 'Shortage Alerts': 'Alerts', 'Demand Forecast': 'Forecast' };

export default function DashboardSidebar({ me, collapsed, onToggle }: { me: Me; collapsed: boolean; onToggle: () => void }) {
  const path = here(usePathname());
  const { signOut } = useSession();
  const { data } = useOverview();
  const items = SIDEBAR[me.role];
  const feed = data?.activity ?? [];

  return (
    <>
      <aside className={`${styles.sidebar} ${collapsed ? styles.collapsed : styles.expanded}`} aria-label="Dashboard">
        <div className={styles.topSection}>
          <div className={styles.userInfo}>
            <div className={styles.avatar} aria-hidden="true">{initials(me.name)}</div>
            {!collapsed && <div className={styles.userMeta}><span className={styles.userName} title={me.name}>{me.name}</span><span className={styles.userRole}>{me.role}</span></div>}
          </div>
          <nav className={styles.nav} aria-label="Dashboard pages">
            {items.map(({ icon: Icon, label, path: to }) => (
              <Link key={to} href={to} className={`${styles.navItem} ${path === to ? styles.activeItem : ''}`} aria-current={path === to ? 'page' : undefined} title={collapsed ? label : undefined}>
                <span className={styles.icon}><Icon size={20} aria-hidden="true" /></span>
                <span className={collapsed ? 'sr' : undefined}>{label}</span>
              </Link>
            ))}
          </nav>
        </div>
        <div className={styles.bottomSection}>
          {!collapsed && feed.length > 0 && (
            <section className={styles.activity} aria-label="Latest stock and requests">
              <h2 className={styles.activityTitle}>Recent activity</h2>
              <div className={styles.activityFeed}>
                <div className={styles.activityTrack} style={{ '--rows': feed.length } as React.CSSProperties}>
                  {[...feed, ...feed].map((a, i) => <p key={i} className={styles.activityItem} aria-hidden={i >= feed.length || undefined}><i className={styles[a.kind]} />{describe(a)}<time dateTime={a.at}>{ago(a.at)}</time></p>)}
                </div>
              </div>
            </section>
          )}
          <button onClick={() => void signOut()} className={`${styles.navItem} ${styles.logout}`} title={collapsed ? 'Sign out' : undefined}>
            <span className={styles.icon}><LogOut size={20} aria-hidden="true" /></span><span className={collapsed ? 'sr' : undefined}>Sign out</span>
          </button>
          <button onClick={onToggle} className={styles.toggleBtn} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} aria-expanded={!collapsed}>
            {collapsed ? <ChevronRight size={20} /> : <ChevronLeft size={20} />}
          </button>
        </div>
      </aside>
      {/* On a phone the sidebar becomes a tab bar. Everything else is in the menu. */}
      <nav className={styles.tabs} aria-label="Dashboard tabs">
        {items.slice(0, 5).map(({ icon: Icon, label, path: to }) => (
          <Link key={to} href={to} className={path === to ? styles.tabActive : undefined} aria-current={path === to ? 'page' : undefined}><Icon size={20} aria-hidden="true" /><span>{SHORT[label] ?? label}</span></Link>
        ))}
      </nav>
    </>
  );
}
