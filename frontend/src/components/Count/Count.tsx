'use client';

import { useEffect, useRef, useState } from 'react';
import { useCountUp } from '@/hooks/useCountUp';

/** A figure that counts up once it is on screen. A dash stands in until the real value arrives. */
export default function Count({ value, duration = 1400 }: { value?: number; duration?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const watch = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setVisible(true); watch.disconnect(); } });
    watch.observe(ref.current!);
    return () => watch.disconnect();
  }, []);
  const shown = useCountUp(value ?? 0, duration, visible && value !== undefined);
  if (value === undefined) return <span ref={ref} aria-label="Not loaded yet">—</span>;
  return <span ref={ref}><span aria-hidden="true">{shown.toLocaleString('en-IN')}</span><span className="sr">{value.toLocaleString('en-IN')}</span></span>;
}
