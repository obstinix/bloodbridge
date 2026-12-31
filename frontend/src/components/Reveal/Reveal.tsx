'use client';

import { useEffect } from 'react';

export default function Reveal() {
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const seen = new WeakSet<Element>(), waiting = new Set<HTMLElement>();
    let frame = 0;

    const play = () => {
      frame = 0;
      for (const el of waiting) {
        if (el.isConnected && el.getBoundingClientRect().top > innerHeight - 24) continue;
        waiting.delete(el);
        el.dataset.reveal = 'play';
        setTimeout(() => delete el.dataset.reveal, 1100);
      }
    };
    const soon = () => { if (waiting.size && !frame) frame = requestAnimationFrame(play); };
    const find = () => {
      document.querySelectorAll<HTMLElement>('.reveal').forEach((el) => {
        if (seen.has(el)) return;
        seen.add(el);
        if (el.getBoundingClientRect().top < innerHeight) return;
        el.dataset.reveal = 'wait';
        waiting.add(el);
      });
      soon();
    };
    find();
    const added = new MutationObserver(find);
    added.observe(document.body, { childList: true, subtree: true });
    addEventListener('scroll', soon, { passive: true });
    addEventListener('resize', soon);
    return () => { added.disconnect(); cancelAnimationFrame(frame); removeEventListener('scroll', soon); removeEventListener('resize', soon); };
  }, []);
  return null;
}
