'use client';

import React from 'react';
import { LazyMotion, MotionConfig } from 'motion/react';

const features = () => import('./features').then((f) => f.default);

/** Movement for the interface. The library arrives after the page, and people who prefer less motion get none. */
export default function Motion({ children }: { children: React.ReactNode }) {
  return <LazyMotion features={features} strict><MotionConfig reducedMotion="user">{children}</MotionConfig></LazyMotion>;
}
