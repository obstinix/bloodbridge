'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Reel from '@/components/Film/Reel';
import Logo from '@/components/Logo/Logo';
import { plural } from '@/lib/format';
import { useOverview, useSession } from '@/lib/session';
import styles from './auth.module.css';

/** Sign-in and registration: inside the vessel of the first chapter, slowed down, with one sheet of glass in front of it. */
export default function AuthShell({ title, desc, wide = false, children }: { title: string; desc: string; wide?: boolean; children: React.ReactNode }) {
  const router = useRouter(), { me } = useSession(), { data } = useOverview(), open = data?.totals.open_requests;
  useEffect(() => { if (me) router.replace(`/dashboard/${me.role}`); }, [me, router]);
  return (
    <div className={styles.scene}>
      <Reel p={0} speed={0.38} still="chapter-1" light className={styles.reel} />
      <header className={styles.top}><Link href="/"><Logo size={30} /></Link>{!!open && <p>{plural(open, 'request')} {open === 1 ? 'is' : 'are'} open right now.</p>}</header>
      <main id="main" tabIndex={-1} className={`glass ${styles.sheet} ${wide ? styles.wide : ''}`}>
        <div><h1 className={styles.title}>{title}</h1><p className={styles.desc}>{desc}</p></div>
        {children}
      </main>
    </div>
  );
}
