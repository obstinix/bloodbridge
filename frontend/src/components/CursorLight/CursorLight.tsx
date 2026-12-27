'use client';

import { useEffect, useRef } from 'react';
import styles from './CursorLight.module.css';

const DOTS = 28; // the spacing of the dots behind the hero
const REACH = 14; // how far, in pixels, the headline's shadow can fall

/**
 * A lamp under the mouse. Put it in a section: it follows the mouse there, a little behind, and lights the
 * dots it passes. An element marked data-shade in that section casts a shadow away from it, and any element
 * marked data-glow in <main> gets a small light of its own. Does nothing on touch or with reduced motion.
 */
export default function CursorLight() {
  const lamp = useRef<HTMLDivElement>(null);
  const dots = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = lamp.current!, area = el.parentElement!, main = area.closest('main') ?? area;
    const shade = area.querySelector<HTMLElement>('[data-shade]');
    const able = matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)');
    const to = { x: 0, y: 0 }, at = { x: 0, y: 0 };
    let frame = 0, last = 0;

    const draw = (now: number) => {
      // The same speed on every screen, whatever its refresh rate
      const ease = 1 - Math.exp(-Math.min(now - last, 50) / 90);
      last = now;
      at.x += (to.x - at.x) * ease;
      at.y += (to.y - at.y) * ease;
      const half = el.offsetWidth / 2, left = at.x - half, top = at.y - half;
      el.style.transform = `translate3d(${left}px, ${top}px, 0)`;
      // The lamp moves over the dots, so its own copy of them has to stay where the real ones are
      dots.current!.style.transform = `translate3d(${-(((left % DOTS) + DOTS) % DOTS)}px, ${-(((top % DOTS) + DOTS) % DOTS)}px, 0)`;
      if (shade) {
        const from = area.getBoundingClientRect(), box = shade.getBoundingClientRect();
        const dx = box.left - from.left + box.width / 2 - at.x, dy = box.top - from.top + box.height / 2 - at.y;
        const far = Math.hypot(dx, dy) || 1, cast = Math.min(REACH, far / 14);
        shade.style.textShadow = `${(dx / far) * cast}px ${(dy / far) * cast}px 10px rgba(0, 0, 0, 0.85)`;
      }
      frame = Math.abs(to.x - at.x) + Math.abs(to.y - at.y) > 0.2 ? requestAnimationFrame(draw) : 0;
    };

    const move = (e: PointerEvent) => {
      if (e.pointerType === 'touch' || !able.matches) return;
      const box = area.getBoundingClientRect();
      to.x = e.clientX - box.left;
      to.y = e.clientY - box.top;
      if (!el.dataset.on) { at.x = to.x; at.y = to.y; el.dataset.on = 'true'; } // appears where the mouse came in
      if (!frame) { last = performance.now(); frame = requestAnimationFrame(draw); }
    };
    const leave = () => { delete el.dataset.on; if (shade) shade.style.textShadow = ''; cancelAnimationFrame(frame); frame = 0; };
    const glow = (e: PointerEvent) => {
      const card = e.pointerType !== 'touch' && able.matches && (e.target as Element).closest<HTMLElement>('[data-glow]');
      if (!card) return;
      const box = card.getBoundingClientRect();
      card.style.setProperty('--glow-x', `${e.clientX - box.left}px`);
      card.style.setProperty('--glow-y', `${e.clientY - box.top}px`);
    };

    area.addEventListener('pointermove', move);
    area.addEventListener('pointerleave', leave);
    main.addEventListener('pointermove', glow as EventListener);
    able.addEventListener('change', leave);
    return () => {
      leave();
      area.removeEventListener('pointermove', move);
      area.removeEventListener('pointerleave', leave);
      main.removeEventListener('pointermove', glow as EventListener);
      able.removeEventListener('change', leave);
    };
  }, []);

  return <div ref={lamp} className={styles.lamp} aria-hidden="true"><div ref={dots} className={styles.dots} /></div>;
}
