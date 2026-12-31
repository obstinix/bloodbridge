'use client';

/// <reference types="react/experimental" />
import { useEffect, useState, ViewTransition } from 'react';
import { usePathname } from 'next/navigation';

export default function PageTransition({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const [shown, setShown] = useState(path);
  useEffect(() => setShown(path), [path]);
  return <ViewTransition default="none" update={path === shown ? 'none' : 'page'}>{children}</ViewTransition>;
}
