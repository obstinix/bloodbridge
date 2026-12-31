'use client';

import React, { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import ServerNotice from '@/components/Notice/Notice';
import { useSession } from '@/lib/session';
import styles from './layout.module.css';

/** Opens a page only for the people it is meant for. The bars around it belong to components/AppShell. */
export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const path = usePathname();
  const { me, error, refresh } = useSession();

  // Each role has its own pages. The server checks this too, on every request.
  const area = path.startsWith('/donor-card') ? 'donor' : path.startsWith('/analytics') ? 'admin' : path.match(/^\/dashboard\/(donor|hospital|admin)/)?.[1];
  const wrong = me && area && area !== me.role;
  useEffect(() => {
    if (me === null) router.replace('/login');
    else if (wrong) router.replace(`/dashboard/${me.role}`);
  }, [me, wrong, router]);

  return (
    <main id="main" tabIndex={-1} className={styles.mainContent}>
      {me && !wrong ? children : (
        <div className={styles.gate}>
          {!error && <p>{me === undefined ? 'Opening your dashboard' : 'Taking you to the right page'}</p>}
          <ServerNotice error={error} waiting={me === undefined} retry={() => void refresh()} />
        </div>
      )}
    </main>
  );
}
