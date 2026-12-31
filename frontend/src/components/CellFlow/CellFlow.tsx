'use client';

import { useEffect, useRef } from 'react';

const COUNT = 54;

/** Red cells crossing an arch, drawn faintly behind the sign-in panel. It rests when nobody can see it, and stands still for people who prefer less motion. */
export default function CellFlow({ className }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!, ctx = canvas.getContext('2d');
    if (!ctx) return;
    const still = matchMedia('(prefers-reduced-motion: reduce)');
    // The same start every time, so the picture is composed rather than random
    let seed = 7;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const cells = Array.from({ length: COUNT }, () => {
      const near = random();
      return { at: random(), lane: (random() + random() - 1) * (0.05 + near * 0.12), near, size: 3.5 + near * near * 11, speed: 0.011 + near * 0.02, turn: random() * Math.PI, spin: (random() - 0.5) * 0.7 };
    }).sort((a, b) => a.near - b.near);
    let w = 0, h = 0, frame = 0, last = 0, seen = true;

    const draw = () => {
      ctx.clearRect(0, 0, w, h);
      for (const c of cells) {
        const t = c.at * 1.3 - 0.15, x = t * w;
        const y = h * (0.86 - 0.6 * Math.sin(Math.PI * Math.min(1, Math.max(0, t)))) + c.lane * h;
        const flat = 0.35 + 0.6 * Math.abs(Math.sin(c.turn)); // seen edge-on or face-on as it turns
        ctx.save();
        ctx.translate(x, y); ctx.rotate(c.turn * 0.6); ctx.scale(1, flat);
        ctx.globalAlpha = (0.14 + c.near * 0.4) * (w < 600 ? 0.5 : 1);
        const body = ctx.createRadialGradient(0, 0, c.size * 0.1, 0, 0, c.size);
        body.addColorStop(0, '#4a0b18'); body.addColorStop(0.45, '#7d1226'); body.addColorStop(0.75, '#C41E3A'); body.addColorStop(1, '#6d1022');
        ctx.fillStyle = body;
        ctx.beginPath(); ctx.arc(0, 0, c.size, 0, 2 * Math.PI); ctx.fill();
        ctx.restore();
      }
    };
    const step = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      for (const c of cells) { c.at = (c.at + c.speed * dt) % 1; c.turn += c.spin * dt; }
      draw();
      frame = requestAnimationFrame(step);
    };
    const wake = () => {
      cancelAnimationFrame(frame); frame = 0;
      if (seen && !document.hidden && !still.matches) { last = performance.now(); frame = requestAnimationFrame(step); } else draw();
    };
    const size = new ResizeObserver(() => {
      const ratio = Math.min(1.5, devicePixelRatio);
      w = canvas.clientWidth; h = canvas.clientHeight;
      canvas.width = w * ratio; canvas.height = h * ratio;
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      draw();
    });
    size.observe(canvas);
    const watch = new IntersectionObserver(([e]) => { seen = e.isIntersecting; wake(); });
    watch.observe(canvas);
    document.addEventListener('visibilitychange', wake);
    still.addEventListener('change', wake);
    return () => { cancelAnimationFrame(frame); size.disconnect(); watch.disconnect(); document.removeEventListener('visibilitychange', wake); still.removeEventListener('change', wake); };
  }, []);
  return <canvas ref={ref} className={className} aria-hidden="true" />;
}
