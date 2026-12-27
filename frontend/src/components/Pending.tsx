'use client';

import { usePathname } from 'next/navigation';

/** Temporary, for checkpoint 1: pages in this list still show the old sample data. Removed at the end of step 3. */
const PENDING = ['/inventory', '/emergency', '/map', '/compatibility', '/leaderboard', '/rare-blood', '/chatbot', '/widget', '/donor-card', '/analytics',
  '/dashboard/donor/donate', '/dashboard/donor/history', '/dashboard/donor/impact', '/dashboard/donor/schedule', '/dashboard/hospital', '/dashboard/hospital/submit-request',
  '/dashboard/admin', '/dashboard/admin/alerts', '/dashboard/settings'];

export default function Pending() {
  if (!PENDING.includes(usePathname().replace(/(.)\/$/, '$1'))) return null;
  return <p style={{ position: 'fixed', bottom: 16, left: '50%', transform: 'translateX(-50%)', zIndex: 300, width: 'max-content', maxWidth: '92vw', padding: '8px 16px', background: 'var(--ink)', color: 'var(--canvas)', borderRadius: 4, fontSize: 13 }}>Not restored yet. This page still shows the old sample data.</p>;
}
