'use client';

import React, { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import ServerNotice from '@/components/Notice/Notice';
import { useSession } from '@/lib/session';
import styles from './layout.module.css';

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const path = usePathname();
  const { me, error, refresh } = useSession();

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
