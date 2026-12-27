'use client';

import { useEffect } from 'react';

/**
 * Plays the entrance of every `.reveal` element, including ones that arrive later with data.
 * Elements are visible without this script. It only dims those still below the screen,
 * and never to nothing, so a section can not be left blank.
 */
export default function Reveal() {
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const seen = new WeakSet<Element>();
    const watch = new IntersectionObserver((entries) => {
      for (const { isIntersecting, target } of entries) {
        if (!isIntersecting) continue;
        watch.unobserve(target);
        const el = target as HTMLElement;
        el.dataset.reveal = 'play';
        setTimeout(() => delete el.dataset.reveal, 1100);
      }
    }, { rootMargin: '0px 0px -24px 0px' });
    const find = () => document.querySelectorAll<HTMLElement>('.reveal').forEach((el) => {
      if (seen.has(el)) return;
      seen.add(el);
      if (el.getBoundingClientRect().top < innerHeight) return;
      el.dataset.reveal = 'wait';
      watch.observe(el);
    });
    find();
    const added = new MutationObserver(find);
    added.observe(document.body, { childList: true, subtree: true });
    return () => { added.disconnect(); watch.disconnect(); };
  }, []);
  return null;
}
