'use client';

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import styles from './Landing.module.css';

const base = process.env.NEXT_PUBLIC_BASE_PATH ?? '';
const Scene = dynamic(() => import('./Scene'), { ssr: false });
const useLayout = typeof window === 'undefined' ? useEffect : useLayoutEffect;

type State = 'still' | 'loading' | 'live';
/** `film` says whether sections hold still for the scene. `state` says what is being shown behind them. */
export interface SceneState { state: State; film: boolean; ready: () => void; fail: () => void }

/** A graphics chip is needed. A browser that would draw this with its processor alone is better off with the picture. */
function able(any: boolean) {
  try {
    const c = document.createElement('canvas'), gl = c.getContext('webgl2', { failIfMajorPerformanceCaveat: !any });
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    return !!gl;
  } catch { return false; }
}

/**
 * Decides between the scene and its picture. The picture stays for people who prefer less motion or save data,
 * where the scene can not be drawn, and when it stops working. `?scene=still` and `?scene=live` choose by hand.
 */
export function useScene(): SceneState {
  const [state, setState] = useState<State>('still');
  const [film, setFilm] = useState(false);
  useLayout(() => {
    const asked = new URLSearchParams(location.search).get('scene'), calm = matchMedia('(prefers-reduced-motion: reduce)');
    const saver = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
    // In a low window, such as a phone on its side or a page zoomed to 200%, a section that holds still would not fit
    if (calm.matches || asked === 'still' || innerHeight < 620 || (saver && asked !== 'live')) return;
    setFilm(true);
    let timer = 0, idle = 0;
    // The words come first. The scene is asked for once the page has settled, or as soon as someone moves. On a touch
    // screen it waits for the first touch: the drop has no mouse to answer to, so until then the picture looks the same.
    const waits = matchMedia('(pointer: coarse)').matches && asked !== 'live';
    const start = () => {
      stop();
      if (able(asked === 'live')) setState('loading'); else if (scrollY < innerHeight / 2) setFilm(false);
    };
    const soon = () => { timer = window.setTimeout(() => { idle = (window.requestIdleCallback ?? ((f: () => void) => setTimeout(f, 1)))(start, { timeout: 1500 }) as number; }, 700); };
    const events = ['pointermove', 'touchstart', 'wheel', 'keydown', 'scroll'] as const;
    const stop = () => { clearTimeout(timer); window.cancelIdleCallback?.(idle); events.forEach((e) => removeEventListener(e, start)); removeEventListener('load', soon); };
    events.forEach((e) => addEventListener(e, start, { passive: true, once: true }));
    if (waits) { /* the first touch */ } else if (document.readyState === 'complete') soon(); else addEventListener('load', soon, { once: true });
    const change = () => { if (calm.matches) { stop(); setState('still'); setFilm(false); } };
    calm.addEventListener('change', change);
    return () => { stop(); calm.removeEventListener('change', change); };
  }, []);
  const ready = useCallback(() => setState((s) => (s === 'loading' ? 'live' : s)), []);
  const fail = useCallback(() => setState('still'), []);
  return { state, film, ready, fail };
}

/** If the scene breaks, the picture comes back and the page goes on. */
class Guard extends React.Component<{ fail: () => void; children: React.ReactNode }, { broken: boolean }> {
  state = { broken: false };
  static getDerivedStateFromError() { return { broken: true }; }
  componentDidCatch() { this.props.fail(); }
  render() { return this.state.broken ? null : this.props.children; }
}

export default function SceneGate({ scene }: { scene: SceneState }) {
  const box = useRef<HTMLDivElement>(null);
  return (
    <>
      <div className={styles.picture} aria-hidden="true">
        <picture>
          <source media="(max-width: 900px)" srcSet={`${base}/scene/drop-tall.avif`} type="image/avif" />
          <source media="(max-width: 900px)" srcSet={`${base}/scene/drop-tall.webp`} type="image/webp" />
          <source srcSet={`${base}/scene/drop-wide.avif`} type="image/avif" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`${base}/scene/drop-wide.webp`} alt="" decoding="async" fetchPriority="low" />
        </picture>
      </div>
      {scene.state !== 'still' && <div ref={box} className={styles.canvas} aria-hidden="true"><Guard fail={scene.fail}><Scene ready={scene.ready} fail={scene.fail} /></Guard></div>}
    </>
  );
}
