'use client';

/// <reference types="react/experimental" />
import { useEffect, useState, ViewTransition } from 'react';
import { usePathname } from 'next/navigation';

/**
 * Fades and lifts one page into the next. Browsers without view transitions simply change page.
 * It is switched on only while the address changes. A transition also puts the keyboard's focus back where it was
 * when it began, so one that ran for any other reason could take the focus from a field someone is typing in.
 */
export default function PageTransition({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const [shown, setShown] = useState(path);
  useEffect(() => setShown(path), [path]);
  return <ViewTransition default="none" update={path === shown ? 'none' : 'page'}>{children}</ViewTransition>;
}
