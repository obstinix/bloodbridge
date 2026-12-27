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
    const seen = new WeakSet<Element>(), waiting = new Set<HTMLElement>();
    let frame = 0;

    // Everything on screen or already passed plays, so a jump to the end leaves nothing dimmed behind.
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
      soon(); // new content can also push a waiting element up onto the screen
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
