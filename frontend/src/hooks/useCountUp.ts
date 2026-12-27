import { useEffect, useRef, useState } from 'react';

/** Counts to a number, starting from the one already shown. */
export function useCountUp(target: number, duration = 1200, trigger = true) {
  const [count, setCount] = useState(0);
  const shown = useRef(0);
  useEffect(() => {
    if (!trigger) return;
    const from = shown.current;
    if (from === target) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { shown.current = target; setCount(target); return; }
    let frame = 0;
    const start = performance.now();
    const step = (now: number) => {
      const progress = Math.min(Math.max(now - start, 0) / duration, 1);
      shown.current = Math.round(from + (target - from) * (1 - (1 - progress) ** 3));
      setCount(shown.current);
      if (progress < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [target, duration, trigger]);
  return count;
}
