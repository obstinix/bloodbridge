'use client';

import { useEffect, type RefObject } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';
import { stage } from './stage';

gsap.registerPlugin(useGSAP, ScrollTrigger);

/** Follows the page as it scrolls and says how far the story is. The sections marked data-act hold still for a while, then hand over to the next. */
export function useFilm(root: RefObject<HTMLElement | null>, on: boolean) {
  useGSAP(() => {
    if (!on) return;
    let marks: [number, number][] = [];
    const measure = () => {
      const el = (name: string) => { const b = root.current!.querySelector(`[data-act="${name}"]`)!.getBoundingClientRect(); return { top: b.top + scrollY, end: b.bottom + scrollY - innerHeight }; };
      const eight = el('eight'), bridge = el('bridge'), arrival = el('arrival');
      marks = [[0, 0], [eight.top, 1], [Math.max(eight.top + 1, eight.end), 1.3], [bridge.top, 2], [Math.max(bridge.top + 1, bridge.end), 2.3], [arrival.top + innerHeight * 0.1, 3], [arrival.end + innerHeight * 0.35, 3.4], [arrival.end + innerHeight * 0.95, 4]];
    };
    const at = (y: number) => {
      let i = 1;
      while (i < marks.length - 1 && y > marks[i][0]) i++;
      const [[y0, a], [y1, b]] = [marks[i - 1], marks[i]];
      return a + (b - a) * Math.min(1, Math.max(0, (y - y0) / Math.max(1, y1 - y0)));
    };
    const film = ScrollTrigger.create({ trigger: root.current, start: 0, end: 'max', onRefresh: () => { measure(); stage.position = at(scrollY); }, onUpdate: () => { stage.position = at(scrollY); } });
    // Words leave with their part of the story, so no stream has to run through them
    gsap.utils.toArray<HTMLElement>('[data-act="eight"] > *, [data-act="bridge"] > *').forEach((el) => gsap.fromTo(el, { opacity: 1 }, { opacity: 0, ease: 'none', immediateRender: false, scrollTrigger: { trigger: el.parentElement, start: 'bottom bottom', end: 'bottom 52%', scrub: true } }));
    measure();
    stage.position = at(scrollY);
    // The page grows when figures arrive
    let tall = root.current!.offsetHeight, timer = 0;
    const size = new ResizeObserver(([e]) => { const now = Math.round(e.contentRect.height); if (Math.abs(now - tall) < 2) return; tall = now; clearTimeout(timer); timer = window.setTimeout(() => ScrollTrigger.refresh(), 160); });
    size.observe(root.current!);
    return () => { clearTimeout(timer); size.disconnect(); film.kill(); };
  }, { scope: root, dependencies: [on] });
}

/** Headlines come in line by line, the first time they are reached. They are whole without this. */
export function useEntrances(root: RefObject<HTMLElement | null>) {
  useGSAP(() => {
    const media = gsap.matchMedia();
    media.add('(prefers-reduced-motion: no-preference)', () => {
      gsap.utils.toArray<HTMLElement>('[data-rise]').forEach((el) => {
        if (el.getBoundingClientRect().top < innerHeight) return;
        gsap.from(el, { yPercent: 40, opacity: 0.001, duration: 0.9, ease: 'power3.out', delay: Number(el.dataset.rise) * 0.09, scrollTrigger: { trigger: el, start: 'top 94%', once: true } });
      });
    });
  }, { scope: root });
  useEffect(() => () => ScrollTrigger.clearScrollMemory(), []);
}
