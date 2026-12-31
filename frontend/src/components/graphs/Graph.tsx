'use client';

import React, { createContext, useCallback, useContext, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import Button from '../Button/Button';
import styles from './Graph.module.css';

export interface Table { head: string[]; rows: (string | number)[][] }
type Show = (at: Element, content: React.ReactNode) => void;
const Tips = createContext<{ show: Show; hide: () => void }>({ show: () => {}, hide: () => {} });
const useLayout = typeof window === 'undefined' ? useEffect : useLayoutEffect;

interface PointProps { label: string; tip: React.ReactNode; as?: 'g' | 'div'; className?: string; style?: React.CSSProperties; children?: React.ReactNode; onOver?: (on: boolean) => void }

/** One thing in a graph that can be pointed at or reached with the arrow keys. Both show the same tooltip, and screen readers get the label. */
export function Point({ label, tip, as: Tag = 'g', className = '', onOver, ...rest }: PointProps) {
  const { show, hide } = useContext(Tips);
  const on = (e: React.SyntheticEvent<Element>) => { show(e.currentTarget, tip); onOver?.(true); };
  const off = () => { hide(); onOver?.(false); };
  return <Tag {...rest} data-point="" role="img" aria-label={label} tabIndex={-1} className={`${styles.point} ${className}`} onPointerEnter={on} onPointerLeave={off} onFocus={on} onBlur={off} />;
}

/** The words of a tooltip: what it is, then each figure with its name. */
export const Tip = ({ title, rows }: { title: string; rows: [string | number, string][] }) => <><b>{title}</b>{rows.map(([value, name]) => <span key={name}><strong>{value}</strong> {name}</span>)}</>;

/**
 * The frame every graph shares: one tooltip, one entrance, arrow keys between its points, and the same figures as a table.
 * It hands its width to the drawing, so lines and letters keep their size on every screen.
 */
export default function Graph({ label, table, caption, className = '', children }: { label: string; table: Table; caption?: React.ReactNode; className?: string; children: (width: number) => React.ReactNode }) {
  const figure = useRef<HTMLElement>(null), plot = useRef<HTMLDivElement>(null), note = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [asTable, setAsTable] = useState(false);
  const [stage, setStage] = useState<'still' | 'wait' | 'play'>('still');
  const [tip, setTip] = useState<{ x: number; y: number; bottom: number; content: React.ReactNode }>();
  const id = useId();

  useLayout(() => {
    const el = plot.current;
    if (!el) return;
    const size = new ResizeObserver(() => setWidth(el.clientWidth));
    setWidth(el.clientWidth); size.observe(el);
    return () => size.disconnect();
  }, [asTable]);
  // Complete without this. It only holds the drawing back until it can be seen, then lets it grow.
  useLayout(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    setStage('wait');
    const watch = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setStage('play'); watch.disconnect(); } }, { threshold: 0.15 });
    watch.observe(figure.current!);
    return () => watch.disconnect();
  }, []);
  // One stop for the Tab key. The arrow keys do the rest.
  useEffect(() => {
    const all = [...(figure.current?.querySelectorAll<SVGElement | HTMLElement>('[data-point]') ?? [])];
    if (all.length && !all.some((p) => p.tabIndex === 0)) all[0].tabIndex = 0;
  });
  const key = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') { setTip(undefined); return; }
    const by = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key], here = (e.target as Element).closest<HTMLElement>('[data-point]');
    if (!here || (!by && e.key !== 'Home' && e.key !== 'End')) return;
    e.preventDefault();
    const all = [...figure.current!.querySelectorAll<HTMLElement>('[data-point]')], i = all.indexOf(here);
    const next = all[e.key === 'Home' ? 0 : e.key === 'End' ? all.length - 1 : (i + by! + all.length) % all.length];
    here.tabIndex = -1; next.tabIndex = 0; next.focus();
  };
  const show = useCallback<Show>((at, content) => {
    const f = figure.current!.getBoundingClientRect(), b = at.getBoundingClientRect();
    setTip({ x: b.left - f.left + b.width / 2, y: b.top - f.top, bottom: b.bottom - f.top, content });
  }, []);
  const hide = useCallback(() => setTip(undefined), []);
  useLayout(() => {
    const el = note.current;
    if (!el || !tip) return;
    const half = el.offsetWidth / 2, w = figure.current!.clientWidth, under = tip.y < el.offsetHeight + 12;
    el.style.transform = `translate(${Math.max(half, Math.min(w - half, tip.x))}px, ${under ? tip.bottom + 10 : tip.y - 10}px) translate(-50%, ${under ? '0' : '-100%'})`;
  }, [tip]);

  return (
    <figure ref={figure} className={`${styles.graph} ${className}`} data-stage={stage} data-graph onKeyDown={key} aria-labelledby={id}>
      <figcaption id={id} className="sr">{label}</figcaption>
      {asTable ? (
        <div className={styles.scroll} tabIndex={0} role="group" aria-label={`${label}, as a table`}>
          <table className={styles.table}><thead><tr>{table.head.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
            <tbody>{table.rows.map((r, i) => <tr key={i}>{r.map((c, j) => (j ? <td key={j}>{c}</td> : <th key={j} scope="row">{c}</th>))}</tr>)}</tbody></table>
        </div>
      ) : <div ref={plot} className={styles.plot}><Tips.Provider value={{ show, hide }}>{width > 0 && children(width)}</Tips.Provider></div>}
      <div className={styles.foot}><div className={styles.caption}>{!asTable && caption}</div><Button variant="link" className={styles.toggle} onClick={() => { setTip(undefined); setAsTable(!asTable); }}>{asTable ? 'Show as graph' : 'Show as table'}</Button></div>
      {tip && <div ref={note} className={styles.tip} aria-hidden="true">{tip.content}</div>}
    </figure>
  );
}

/** Round steps for an axis that starts at nothing. */
export function ticks(most: number, want = 4) {
  const rough = Math.max(1, most) / want, size = 10 ** Math.floor(Math.log10(rough)), step = Math.max(1, [1, 2, 5, 10].map((n) => n * size).find((n) => n >= rough) ?? size * 10);
  return Array.from({ length: Math.ceil(Math.max(1, most) / step) + 1 }, (_, i) => i * step);
}
export { styles as graph };
