'use client';

import React, { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { useOverview, useSession } from '@/lib/session';
import EmergencyBanner from './EmergencyBanner';

const SECONDS = 8;
const SEEN = 'bloodbridge.banner';
/** Pages where a banner would be in the way: forms, the widget on other people's sites, and scanned cards. */
const QUIET = ['/login', '/register', '/widget/embed', '/offline', '/verify'];

/** Appears when a group really is critical, and once per change rather than on every page. */
export default function EmergencyBannerWrapper() {
  const { data } = useOverview();
  const { me } = useSession();
  const path = usePathname().replace(/(.)\/$/, '$1');
  const [seen, setSeen] = useState<string | null>();
  useEffect(() => setSeen(sessionStorage.getItem(SEEN)), []);

  const worst = data?.groups.filter((g) => g.level === 'critical').sort((a, b) => a.units / a.target - b.units / b.target)[0];
  const id = worst && `${worst.blood_group}:${worst.units}`;
  if (!worst || !id || me?.show_banner === false || seen === undefined || seen === id || QUIET.includes(path)) return null;
  const dismiss = () => { sessionStorage.setItem(SEEN, id); setSeen(id); };
  return <EmergencyBanner key={id} stock={worst} seconds={SECONDS} onDismiss={dismiss} respond={me?.role === 'donor' ? '/dashboard/donor#requests' : '/emergency'} />;
}
