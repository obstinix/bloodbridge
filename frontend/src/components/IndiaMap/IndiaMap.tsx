'use client';

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Maximize, Minus, Plus } from 'lucide-react';
import type { Urgency } from '@/lib/api';
import { distanceKm } from '@/lib/distance';
import IconButton from '../IconButton/IconButton';
import { DROP } from '../Logo/Logo';
import { HEIGHT, NAMES, project, STATES, WIDTH } from './outline';
import styles from './IndiaMap.module.css';

export interface Place { city: string; lat: number; lng: number; level: Urgency | 'calm'; label: string; hospitals: number; centres: number }
interface View { k: number; x: number; y: number } // how many times larger, and which point of the drawing is in the middle
type Side = 'left' | 'right' | 'below' | 'above';

const MOST = 8, CLOSE = 3.4, WHOLE: View = { k: 1, x: WIDTH / 2, y: HEIGHT / 2 };
const GAP = 40; // no two markers are nearer than this, so each has room to be pressed
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const useLayout = typeof window === 'undefined' ? useEffect : useLayoutEffect;

/** The mark of a city: a drop with its own outline for each level, or a ring where there are only donation centres. */
export function Marker({ level, hospitals, centres }: { level: Place['level']; hospitals: boolean; centres: boolean }) {
  return (
    <svg className={styles.mark} data-level={level} width="34" height="34" viewBox="-17 -17 34 34" aria-hidden="true">
      {hospitals && <g className={styles.drop}>
        {level === 'critical' && <path className={styles.outer} d={DROP} transform="scale(1.72) translate(-32 -53.600)" />}
        {level === 'urgent' && <path className={styles.dashed} d={DROP} transform="scale(1.62) translate(-32 -53.600)" />}
        <path className={styles.core} d={DROP} transform={`scale(${level === 'critical' ? 1.2 : level === 'urgent' ? 1.05 : 1.15}) translate(-32 -53.600)`} />
      </g>}
      {centres && <g className={styles.centre} transform={hospitals ? 'translate(9 9)' : 'scale(1.5)'}><circle r="4.500" /><circle className={styles.dot} r="1.500" /></g>}
    </svg>
  );
}

interface Props {
  places: Place[]; selected?: string; onSelect: (city?: string) => void;
  over?: string; onOver: (city?: string) => void;
  /** Lines to every other city with a donation centre, with the distance. */
  arcs?: boolean;
  /** Pixels on the right that something else covers, so a chosen city is not hidden behind it. */
  covered?: number;
}

/** A drawing kept inside the site, so it needs no map service. Drag, wheel, pinch, double-click or use the keys. */
export default function IndiaMap({ places, selected, onSelect, over, onOver, arcs = false, covered = 0 }: Props) {
  const frame = useRef<HTMLDivElement>(null), land = useRef<SVGGElement>(null), name = useRef<HTMLDivElement>(null), tip = useRef<HTMLDivElement>(null);
  const spots = useRef(new Map<string, HTMLElement>()), leaders = useRef(new Map<string, SVGPathElement>()), lines = useRef(new Map<string, { path: SVGPathElement | null; text: HTMLElement | null }>());
  const size = useRef({ w: 0, h: 0, fit: 1 }), at = useRef<View>({ ...WHOLE }), to = useRef<View>({ ...WHOLE }), tick = useRef(0);
  const sides = useRef(new Map<string, Side>()), widths = useRef(new Map<string, number>());
  const fingers = useRef(new Map<number, { x: number; y: number }>()), grip = useRef<{ moved: boolean; time: number; vx: number; vy: number }>({ moved: false, time: 0, vx: 0, vy: 0 });
  const [zoom, setZoom] = useState(1); // only for the buttons and for how a finger behaves
  const live = useRef({ places, selected, over, arcs }); live.current = { places, selected, over, arcs };
  const home = places.find((p) => p.city === selected);
  const others = home && arcs ? places.filter((p) => p.centres && p.city !== home.city) : [];

  /** The country can be pushed to the side, never out of sight. */
  const limit = useCallback((v: View): View => {
    const { w, h, fit } = size.current, k = Math.min(MOST, Math.max(1, v.k)), s = fit * k || 1;
    const hold = (c: number, half: number, all: number) => { const slack = half * 0.75 * Math.min(1, k - 1); return half * 2 >= all ? Math.min(all / 2 + slack, Math.max(all / 2 - slack, c)) : Math.min(all - half + slack, Math.max(half - slack, c)); };
    return { k, x: hold(v.x, w / 2 / s, WIDTH), y: hold(v.y, h / 2 / s, HEIGHT) };
  }, []);

  /** Puts everything where the current view says. Markers and words keep their size, and step aside for each other. */
  const place = useCallback(() => {
    const { w, h, fit } = size.current, v = at.current, s = fit * v.k, { places: all, selected: on, over: hot, arcs: lined } = live.current;
    if (!w) return;
    const X = (x: number) => w / 2 + (x - v.x) * s, Y = (y: number) => h / 2 + (y - v.y) * s;
    land.current?.setAttribute('transform', `translate(${X(0)} ${Y(0)}) scale(${s})`);
    const items = all.map((p) => { const q = project(p.lat, p.lng); return { p, tx: X(q.x), ty: Y(q.y), x: X(q.x), y: Y(q.y) }; });
    for (let round = 0; round < 24; round++) {
      let moved = false;
      for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) {
        const a = items[i], b = items[j]; let dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
        if (d >= GAP) continue;
        if (d < 0.01) { dx = 1; dy = 0; d = 1; }
        const push = (GAP - d) / 2 + 0.05; moved = true;
        a.x -= (dx / d) * push; a.y -= (dy / d) * push; b.x += (dx / d) * push; b.y += (dy / d) * push;
      }
      if (!moved) break;
    }
    // Words go beside their marker, on the first side that is free
    const taken = items.map((i) => ({ l: i.x - 15, r: i.x + 15, t: i.y - 15, b: i.y + 15 }));
    for (const i of [...items].sort((a, b) => Number(b.p.city === on) - Number(a.p.city === on))) {
      const el = spots.current.get(i.p.city), label = el?.querySelector<HTMLElement>('[data-label]');
      if (!el || !label) continue;
      let width = widths.current.get(i.p.city); if (!width) { width = label.offsetWidth; widths.current.set(i.p.city, width); }
      const box = (side: Side) => side === 'left' ? { l: i.x - 19 - width!, r: i.x - 17, t: i.y - 9, b: i.y + 9 } : side === 'right' ? { l: i.x + 17, r: i.x + 19 + width!, t: i.y - 9, b: i.y + 9 } : side === 'below' ? { l: i.x - width! / 2, r: i.x + width! / 2, t: i.y + 16, b: i.y + 34 } : { l: i.x - width! / 2, r: i.x + width! / 2, t: i.y - 36, b: i.y - 18 };
      const natural: Side = i.p.lng < 73.4 ? 'left' : 'right';
      const free = (side: Side) => { const b = box(side); return i.y > -20 && i.y < h + 20 && b.l >= 2 && b.r <= w - 2 && taken.every((t) => t.r <= b.l || t.l >= b.r || t.b <= b.t || t.t >= b.b); };
      const side = [sides.current.get(i.p.city), natural, natural === 'left' ? 'right' : 'left', 'below', 'above'].find((x): x is Side => !!x && free(x as Side));
      el.style.transform = `translate(${i.x.toFixed(1)}px, ${i.y.toFixed(1)}px)`;
      label.dataset.label = side ?? 'none';
      if (side) { sides.current.set(i.p.city, side); taken.push(box(side)); }
      const leader = leaders.current.get(i.p.city), far = Math.hypot(i.x - i.tx, i.y - i.ty) > 5;
      leader?.setAttribute('d', far ? `M${i.tx} ${i.ty}L${i.x} ${i.y}M${i.tx - 2} ${i.ty}a2 2 0 1 0 4 0a2 2 0 1 0 -4 0` : '');
    }
    const from = items.find((i) => i.p.city === on);
    if (lined && from) for (const i of items) {
      const line = lines.current.get(i.p.city);
      if (!line?.path || !line.text) continue;
      const mx = (from.x + i.x) / 2, my = (from.y + i.y) / 2, lift = Math.hypot(i.x - from.x, i.y - from.y) * 0.18;
      line.path.setAttribute('d', `M${from.x} ${from.y}Q${mx} ${my - lift} ${i.x} ${i.y}`);
      const t = 0.56, bez = (a: number, c: number, b: number) => (1 - t) ** 2 * a + 2 * (1 - t) * t * c + t * t * b;
      // Two cities side by side leave no room on the line, so the figure goes under the city instead
      const near = Math.hypot(i.x - from.x, i.y - from.y) < 130;
      line.text.style.transform = near ? `translate(${i.x}px, ${i.y + 28}px) translate(-50%, -50%)` : `translate(${bez(from.x, mx, i.x)}px, ${bez(from.y, my - lift, i.y)}px) translate(-50%, -50%)`;
    }
    const pointed = items.find((i) => i.p.city === hot);
    if (tip.current && pointed) {
      const t = tip.current, half = t.offsetWidth / 2, under = pointed.y < t.offsetHeight + 34;
      t.style.transform = `translate(${Math.min(w - half - 8, Math.max(half + 8, pointed.x))}px, ${under ? pointed.y + 24 : pointed.y - 24}px) translate(-50%, ${under ? '0' : '-100%'})`;
    }
  }, []);

  /** Moves towards the wanted view, quickly at first. A flight to a city goes at an even pace instead. */
  const go = useCallback((want: View, how: 'follow' | 'fly' | 'jump' = 'follow') => {
    to.current = limit(want);
    setZoom(Math.round(to.current.k * 100) / 100);
    cancelAnimationFrame(tick.current);
    if (how === 'jump' || still()) { at.current = { ...to.current }; place(); return; }
    let last = performance.now(); const start = last, from = { ...at.current }, end = to.current, long = 620;
    const step = (now: number) => {
      if (how === 'fly') {
        const p = Math.min(1, (now - start) / long), e = p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2, k = from.k * (end.k / from.k) ** e;
        // The middle moves in step with the zoom, so the city does not swing past
        const share = Math.abs(end.k - from.k) < 0.01 ? e : (1 / from.k - 1 / k) / (1 / from.k - 1 / end.k);
        at.current = { k, x: from.x + (end.x - from.x) * share, y: from.y + (end.y - from.y) * share };
        place();
        if (p < 1) tick.current = requestAnimationFrame(step); else { at.current = { ...end }; place(); }
        return;
      }
      const ease = 1 - Math.exp(-Math.min(50, now - last) / 65); last = now;
      const a = at.current; a.k += (end.k - a.k) * ease; a.x += (end.x - a.x) * ease; a.y += (end.y - a.y) * ease;
      const near = Math.abs(end.k - a.k) < 0.002 && Math.hypot(end.x - a.x, end.y - a.y) * size.current.fit * a.k < 0.3;
      if (near) at.current = { ...end };
      place();
      if (!near) tick.current = requestAnimationFrame(step);
    };
    tick.current = requestAnimationFrame(step);
  }, [limit, place]);

  /** Zooms while the point under the pointer stays under the pointer. */
  const zoomAt = useCallback((factor: number, px?: number, py?: number, how: 'follow' | 'jump' = 'follow') => {
    const { w, h, fit } = size.current, v = to.current, k = Math.min(MOST, Math.max(1, v.k * factor));
    const ox = (px ?? w / 2) - w / 2, oy = (py ?? h / 2) - h / 2, a = 1 / (fit * v.k) - 1 / (fit * k);
    go({ k, x: v.x + ox * a, y: v.y + oy * a }, how);
  }, [go]);
  const pan = useCallback((dx: number, dy: number, how: 'follow' | 'jump' = 'follow') => { const v = to.current, s = size.current.fit * v.k; go({ ...v, x: v.x - dx / s, y: v.y - dy / s }, how); }, [go]);

  useLayout(() => {
    const el = frame.current!;
    const measure = () => {
      const first = !size.current.w;
      size.current = { w: el.clientWidth, h: el.clientHeight, fit: Math.min(el.clientWidth / (WIDTH + 24), el.clientHeight / (HEIGHT + 16)) };
      at.current = limit(at.current); to.current = limit(to.current); widths.current.clear();
      if (first) el.dataset.ready = '';
      place();
    };
    measure();
    const watch = new ResizeObserver(measure); watch.observe(el);
    void document.fonts?.ready.then(measure);
    // React can not stop the page from scrolling under a wheel, so this one is added by hand
    const wheel = (e: WheelEvent) => {
      if (e.deltaY > 0 && to.current.k <= 1.001) return; // already the whole country: let the page have it
      e.preventDefault();
      const box = el.getBoundingClientRect();
      zoomAt(Math.exp(-Math.max(-120, Math.min(120, e.deltaMode ? e.deltaY * 24 : e.deltaY)) * (e.ctrlKey ? 0.01 : 0.0022)), e.clientX - box.left, e.clientY - box.top);
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => { watch.disconnect(); el.removeEventListener('wheel', wheel); cancelAnimationFrame(tick.current); };
  }, [limit, place, zoomAt]);
  useLayout(place); // whatever React has just drawn has to be put in its place

  // Choosing a city flies to it. Switching the lines on steps back until every centre can be seen.
  const seen = useRef<string>(undefined), known = places.length > 0;
  useEffect(() => {
    if (!known) return;
    const p = live.current.places.find((x) => x.city === selected), first = seen.current === undefined;
    seen.current = selected ?? '';
    if (!p) { if (!first && !selected) go(WHOLE, 'fly'); return; }
    const { w, h, fit } = size.current, c = project(p.lat, p.lng), room = w - covered;
    if (arcs) {
      const all = [c, ...live.current.places.filter((x) => x.centres).map((x) => project(x.lat, x.lng))];
      const l = Math.min(...all.map((q) => q.x)), r = Math.max(...all.map((q) => q.x)), t = Math.min(...all.map((q) => q.y)), b = Math.max(...all.map((q) => q.y));
      const k = Math.min(MOST, Math.max(1, Math.min((room - 150) / fit / (r - l || 1), (h - 130) / fit / (b - t || 1))));
      go({ k, x: (l + r) / 2 + covered / 2 / (fit * k), y: (t + b) / 2 }, 'fly');
    } else go({ k: CLOSE, x: c.x + covered / 2 / (fit * CLOSE), y: c.y }, first ? 'jump' : 'fly');
  }, [selected, arcs, known, covered, go]);

  const spot = (e: { clientX: number; clientY: number }) => { const box = frame.current!.getBoundingClientRect(); return { x: e.clientX - box.left, y: e.clientY - box.top }; };
  const say = (text: string, p?: { x: number; y: number }, aloud = false) => {
    const el = name.current!;
    el.ariaHidden = aloud ? null : 'true'; // a moving mouse should not make a screen reader talk
    el.textContent = text; el.dataset.on = text ? 'true' : '';
    if (p) el.style.transform = `translate(${Math.min(size.current.w - el.offsetWidth - 8, p.x + 14)}px, ${Math.max(6, p.y - 30)}px)`;
  };
  const under = (e: { target: EventTarget }) => (e.target as Element).getAttribute?.('data-state') ?? '';

  const down = (e: React.PointerEvent) => {
    if (e.button !== 0 || (e.target as Element).closest('[data-tools]')) return;
    fingers.current.set(e.pointerId, spot(e));
    grip.current = { moved: grip.current.moved && fingers.current.size > 1, time: e.timeStamp, vx: 0, vy: 0 };
  };
  const move = (e: React.PointerEvent) => {
    const p = spot(e), old = fingers.current.get(e.pointerId), g = grip.current;
    if (!old) { if (e.pointerType === 'mouse') say((e.target as Element).closest('[data-spot]') ? '' : under(e), p); return; }
    if (fingers.current.size === 2) {
      const other = [...fingers.current].find(([id]) => id !== e.pointerId)![1];
      const was = Math.hypot(old.x - other.x, old.y - other.y), is = Math.hypot(p.x - other.x, p.y - other.y);
      fingers.current.set(e.pointerId, p); g.moved = true;
      pan((p.x - old.x) / 2, (p.y - old.y) / 2, 'jump');
      if (was > 10) zoomAt(is / was, (p.x + other.x) / 2, (p.y + other.y) / 2, 'jump');
      return;
    }
    // One finger scrolls the page until the map has been zoomed
    if (e.pointerType === 'touch' && to.current.k <= 1.01) return;
    const dx = p.x - old.x, dy = p.y - old.y;
    if (!g.moved) { if (Math.hypot(dx, dy) < 4) return; g.moved = true; say(''); frame.current!.setPointerCapture(e.pointerId); frame.current!.dataset.held = ''; }
    const dt = Math.max(1, e.timeStamp - g.time); g.time = e.timeStamp;
    g.vx = g.vx * 0.7 + (dx / dt) * 0.3; g.vy = g.vy * 0.7 + (dy / dt) * 0.3;
    fingers.current.set(e.pointerId, p);
    pan(dx, dy, 'jump');
  };
  const up = (e: React.PointerEvent) => {
    if (!fingers.current.delete(e.pointerId)) return;
    const g = grip.current; delete frame.current!.dataset.held;
    if (fingers.current.size || !g.moved) { if (!g.moved && e.pointerType === 'touch') say(under(e), spot(e)); return; }
    // It glides on a little after a quick throw
    if (e.timeStamp - g.time < 60 && !still()) pan(g.vx * 130, g.vy * 130);
    setTimeout(() => { grip.current.moved = false; }, 0);
  };
  const key = (e: React.KeyboardEvent) => {
    const step = 90, by: Record<string, [number, number]> = { ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] };
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (by[e.key]) { if (to.current.k <= 1.001) return; pan(...by[e.key]); } else if (e.key === '+' || e.key === '=') zoomAt(1.5); else if (e.key === '-') zoomAt(1 / 1.5); else return;
    e.preventDefault();
    // Names the state in the middle, which a mouse would do by pointing
    setTimeout(() => { const { w, h } = size.current, box = frame.current?.getBoundingClientRect(); if (box) say(document.elementsFromPoint(box.left + w / 2, box.top + h / 2).map((x) => x.getAttribute('data-state')).find(Boolean) ?? '', { x: w / 2, y: h / 2 }, true); }, still() ? 0 : 420);
  };

  const hot = places.find((p) => p.city === over);
  return (
    <div ref={frame} className={styles.map} role="group" tabIndex={0} aria-label="Map of India with hospitals and donation centres by city. Plus and minus zoom, and the arrow keys move it once it is zoomed." data-near={zoom > 1.01 || undefined} data-zoom={zoom}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onPointerLeave={(e) => { if (e.pointerType === 'mouse') say(''); }} onKeyDown={key} onBlur={() => say('')}
      onDoubleClick={(e) => { if (!(e.target as Element).closest('button')) { const p = spot(e); zoomAt(2, p.x, p.y); } }}>
      <svg className={styles.sheet} aria-hidden="true">
        <g ref={land} className={styles.land}>{STATES.map((d, i) => <path key={i} d={d} data-state={NAMES[i]} vectorEffect="non-scaling-stroke" />)}</g>
        {places.map((p) => <path key={p.city} ref={(el) => { if (el) leaders.current.set(p.city, el); else leaders.current.delete(p.city); }} className={styles.leader} />)}
        {others.map((p) => <path key={p.city} className={styles.arc} ref={(el) => { const l = lines.current.get(p.city) ?? { path: null, text: null }; l.path = el; lines.current.set(p.city, l); }} />)}
      </svg>
      {others.map((p) => <span key={p.city} className={styles.km} ref={(el) => { const l = lines.current.get(p.city) ?? { path: null, text: null }; l.text = el; lines.current.set(p.city, l); }}><span className="sr">{p.city}, </span>{distanceKm(home!, p).toLocaleString('en-IN')} km</span>)}
      {places.map((p) => (
        <button key={p.city} type="button" data-spot={p.city} ref={(el) => { if (el) spots.current.set(p.city, el); else { spots.current.delete(p.city); widths.current.delete(p.city); } }} className={styles.place} data-over={over === p.city || undefined}
          aria-pressed={p.city === selected} aria-label={`${p.city}: ${p.label}`}
          onClick={() => { if (!grip.current.moved) onSelect(p.city === selected ? undefined : p.city); }}
          onPointerEnter={(e) => { if (e.pointerType === 'mouse') onOver(p.city); }} onPointerLeave={() => onOver(undefined)}
          onFocus={(e) => { if (e.currentTarget.matches(':focus-visible')) onOver(p.city); }} onBlur={() => onOver(undefined)}>
          <Marker level={p.level} hospitals={p.hospitals > 0} centres={p.centres > 0} />
          <span className={styles.label} data-label="none" aria-hidden="true">{p.city}</span>
        </button>
      ))}
      <div ref={name} className={styles.state} role="status" />
      {hot && <div ref={tip} className={styles.tip} role="tooltip"><strong>{hot.city}</strong><span>{hot.label}</span></div>}
      <div className={styles.tools} data-tools>
        <IconButton framed label="Zoom in" disabled={zoom >= MOST} onClick={() => zoomAt(1.7)}><Plus size={18} aria-hidden="true" /></IconButton>
        <IconButton framed label="Zoom out" disabled={zoom <= 1} onClick={() => zoomAt(1 / 1.7)}><Minus size={18} aria-hidden="true" /></IconButton>
        <IconButton framed label="Whole country" disabled={zoom <= 1 && !selected} onClick={() => { onSelect(undefined); go(WHOLE, 'fly'); }}><Maximize size={16} aria-hidden="true" /></IconButton>
      </div>
    </div>
  );
}
