'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

/** The previous version of the site used this address. */
export default function OldSignIn() {
  const router = useRouter();
  useEffect(() => router.replace('/login'), [router]);
  return <main id="main" style={{ padding: 'var(--space-9)', textAlign: 'center' }}><Link href="/login">Go to sign in</Link></main>;
}
