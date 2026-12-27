'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useSession } from '@/lib/session';

/** Sends each role to its own dashboard. The layout sends everyone else to sign in. */
export default function DashboardIndexPage() {
  const router = useRouter();
  const { me } = useSession();
  useEffect(() => { if (me) router.replace(`/dashboard/${me.role}`); }, [me, router]);
  return <p style={{ color: 'var(--ink-muted)' }}>Opening your dashboard</p>;
}
