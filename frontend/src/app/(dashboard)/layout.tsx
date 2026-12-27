'use client';

import React, { useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import TopNav from '@/components/TopNav/TopNav';
import DashboardSidebar from '@/components/DashboardSidebar/DashboardSidebar';
import ServerNotice from '@/components/Notice/Notice';
import { useSession } from '@/lib/session';
import styles from './layout.module.css';

const COLLAPSED = 'bloodbridge.sidebar';

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const path = usePathname();
  const { me, error, refresh } = useSession();
  const [collapsed, setCollapsed] = useState(false);
  useEffect(() => setCollapsed(localStorage.getItem(COLLAPSED) === '1'), []);
  const main = useRef<HTMLElement>(null);
  const toggle = () => {
    localStorage.setItem(COLLAPSED, collapsed ? '0' : '1');
    // Slides only for this click. A permanent transition would also run when the window is resized.
    main.current?.setAttribute('data-sliding', '');
    setTimeout(() => main.current?.removeAttribute('data-sliding'), 300);
    setCollapsed(!collapsed);
  };

  // Each role has its own pages. The server checks this too, on every request.
  const area = path.startsWith('/donor-card') ? 'donor' : path.startsWith('/analytics') ? 'admin' : path.match(/^\/dashboard\/(donor|hospital|admin)/)?.[1];
  const wrong = me && area && area !== me.role;
  useEffect(() => {
    if (me === null) router.replace('/login');
    else if (wrong) router.replace(`/dashboard/${me.role}`);
  }, [me, wrong, router]);

  return (
    <div className={styles.dashboardRoot}>
      <TopNav />
      {me && <DashboardSidebar me={me} collapsed={collapsed} onToggle={toggle} />}
      <main ref={main} id="main" tabIndex={-1} className={`${styles.mainContent} ${collapsed ? styles.wide : ''}`}>
        {me && !wrong ? children : (
          <div className={styles.gate}>
            {!error && <p>{me === undefined ? 'Opening your dashboard' : 'Taking you to the right page'}</p>}
            <ServerNotice error={error} waiting={me === undefined} retry={() => void refresh()} />
          </div>
        )}
      </main>
    </div>
  );
}
