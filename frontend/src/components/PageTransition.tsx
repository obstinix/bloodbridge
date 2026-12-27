/// <reference types="react/experimental" />
import { ViewTransition } from 'react';

/** Fades and lifts one page into the next. Browsers without view transitions simply change page. */
export default function PageTransition({ children }: { children: React.ReactNode }) {
  return <ViewTransition default="page">{children}</ViewTransition>;
}
