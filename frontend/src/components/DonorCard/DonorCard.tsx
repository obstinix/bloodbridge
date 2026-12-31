'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { animate, useMotionValue, useSpring } from 'motion/react';
import { QRCodeSVG } from 'qrcode.react';
import type { Card, Group } from '@/lib/api';
import { day, nice, plural, spoken } from '@/lib/format';
import { useAction } from '@/lib/useAction';
import Button from '../Button/Button';
import Logo from '../Logo/Logo';
import Window from './Window';
import styles from './DonorCard.module.css';

const LEAN = 8; // degrees, at most, towards the pointer
const SLICES = [-5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5]; // the thickness of the glass, in pixels
const SETTLE = { type: 'spring', stiffness: 120, damping: 17, mass: 1.1 } as const;
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const serial = (code: string) => `BB-${code.replace(/[^A-Za-z0-9]/g, '').slice(-6).toUpperCase()}`;

/** Without a card it is a blank one in the chosen group, for people who are not donors yet. */
type Props = { card: Card; example?: undefined } | { card?: undefined; example: Group };

function Front({ card, example, live, lean }: Props & { live: boolean; lean?: () => [number, number] }) {
  const group = card?.blood_group ?? example!;
  return (
    <>
      <Logo className={styles.brand} mono />
      {!card && <span className={styles.example}>Example card</span>}
      <Window group={group} live={live} lean={lean} />
      <div className={styles.who}>
        <strong className={styles.name} data-long={(card?.name.length ?? 0) > 18 || undefined}>{card ? card.name : 'Your name'}</strong>
        <span className={styles.status}>{!card ? 'Blank until you register' : card.confirmed_by_staff ? 'Confirmed by staff' : 'Registered donor'}</span>
      </div>
      <span className={styles.group}><span aria-hidden="true">{nice(group)}</span><span className="sr">Blood group {spoken(group)}</span></span>
      <dl className={styles.facts}>
        <div><dt>Given</dt><dd>{card ? plural(card.donations, 'donation') : '–'}</dd></div>
        <div><dt>Donor since</dt><dd>{card ? day(card.since) : '–'}</dd></div>
      </dl>
    </>
  );
}

function Back({ card, link }: { card?: Card; link: string }) {
  return (
    <>
      <div className={styles.field}>
        {card ? link && <QRCodeSVG value={link} size={220} bgColor="#F8F6F4" fgColor="#080808" level="M" title="Scan to check this card" /> : <span className={styles.noCode}>Your code goes here</span>}
      </div>
      <div className={styles.about}>
        <strong>Scan to check this card</strong>
        <p>It says whether the card is current, and whether staff have met you.</p>
        <p>It never shows your name, blood group or number.</p>
        <span className={styles.serial}>{card ? serial(card.code) : 'BB-······'}</span>
      </div>
    </>
  );
}

/**
 * The donor card, as a thing you can pick up. It leans towards the pointer, follows a sideways drag,
 * and settles on the nearest side. A press, Enter or Space turns it over.
 */
export default function DonorCard({ download = false, className = '', ...props }: Props & { download?: boolean; className?: string }) {
  const { card, example } = props;
  const [flipped, setFlipped] = useState(false);
  const [flat, setFlat] = useState(false);
  const [link, setLink] = useState('');
  const { busy, error, run } = useAction();
  const body = useRef<HTMLDivElement>(null), shine = useRef<HTMLDivElement>(null), copy = useRef<HTMLDivElement>(null);
  const turn = useMotionValue(0), leanX = useSpring(0, { stiffness: 160, damping: 18 }), leanY = useSpring(0, { stiffness: 160, damping: 18 });
  const grip = useRef<{ id: number; x: number; from: number; moved: boolean } | null>(null), dragged = useRef(false), goal = useRef(0);

  useEffect(() => setLink(card ? `${location.origin}${process.env.NEXT_PUBLIC_BASE_PATH}/verify/?card=${encodeURIComponent(card.code)}` : ''), [card]);
  useEffect(() => {
    const paint = () => {
      if (body.current) body.current.style.transform = reduced() ? '' : `rotateX(${leanX.get()}deg) rotateY(${turn.get() + leanY.get()}deg)`;
      if (shine.current) shine.current.style.transform = `translateX(${(leanY.get() / LEAN) * 38 + Math.sin((turn.get() * Math.PI) / 180) * 60}%)`;
    };
    const stop = [turn, leanX, leanY].map((v) => v.on('change', paint));
    return () => stop.forEach((off) => off());
  }, [turn, leanX, leanY]);

  const settle = useCallback((to: number, velocity = 0) => {
    goal.current = to;
    setFlipped(Math.abs(Math.round(to / 180)) % 2 === 1);
    if (reduced()) turn.set(to); else animate(turn, to, { ...SETTLE, velocity });
  }, [turn]);

  const down = (e: React.PointerEvent) => {
    dragged.current = false;
    if (e.button !== 0 || reduced() || grip.current) return;
    grip.current = { id: e.pointerId, x: e.clientX, from: turn.get(), moved: false };
  };
  const move = (e: React.PointerEvent<HTMLButtonElement>) => {
    const g = grip.current, box = e.currentTarget.getBoundingClientRect();
    if (g?.id === e.pointerId) {
      const dx = e.clientX - g.x;
      if (!g.moved && Math.abs(dx) > 5) { g.moved = true; g.x = e.clientX; turn.stop(); g.from = turn.get(); leanX.set(0); leanY.set(0); e.currentTarget.setPointerCapture(e.pointerId); return; }
      if (g.moved) turn.set(g.from + Math.max(-190, Math.min(190, (dx / box.width) * 200)));
      return;
    }
    if (e.pointerType !== 'mouse' || reduced()) return;
    leanY.set((((e.clientX - box.left) / box.width) * 2 - 1) * LEAN);
    leanX.set((((e.clientY - box.top) / box.height) * 2 - 1) * -LEAN);
  };
  const up = (e: React.PointerEvent) => {
    const g = grip.current;
    if (g?.id !== e.pointerId) return;
    grip.current = null;
    if (!g.moved) return;
    // The click that follows a drag belongs to the drag
    dragged.current = true;
    const speed = turn.getVelocity();
    settle(Math.round((turn.get() + Math.max(-90, Math.min(90, speed * 0.12))) / 180) * 180, speed);
  };
  const press = () => {
    if (dragged.current) { dragged.current = false; return; }
    settle(goal.current + 180); // from where it is heading, so a second press halfway turns it back
  };

  // The picture is taken of a flat copy, because the tool that draws it knows nothing of depth.
  const save = () => run(async () => {
    flushSync(() => setFlat(true));
    try {
      const { default: html2canvas } = await import('html2canvas');
      const canvas = await html2canvas(copy.current!, { backgroundColor: '#1C0405', scale: 2.5, logging: false });
      const a = document.createElement('a');
      a.download = 'bloodbridge-donor-card.png';
      a.href = canvas.toDataURL('image/png');
      a.click();
    } finally { setFlat(false); }
  });

  const lean = useCallback((): [number, number] => [leanY.get() / LEAN + Math.sin((turn.get() * Math.PI) / 180) * 1.6, leanX.get() / LEAN], [leanX, leanY, turn]);
  const front = (live: boolean) => <Front {...props} live={live} lean={lean} />, back = <Back card={card} link={link} />;
  const who = card ? `Donor card of ${card.name}, ${nice(card.blood_group)}` : `Example donor card, ${nice(example!)}`;
  return (
    <div className={`${styles.holder} ${className}`}>
      <div className={styles.scene} data-side={flipped ? 'back' : 'front'} data-donor-card>
        <div ref={body} className={styles.body}>
          {SLICES.map((z) => <i key={z} className={styles.slice} style={{ transform: `translateZ(${z}px)` }} />)}
          <div className={`${styles.face} ${styles.front}`} aria-hidden={flipped} inert={flipped}>{front(true)}<div ref={shine} className={styles.shine} /></div>
          <div className={`${styles.face} ${styles.back}`} aria-hidden={!flipped} inert={!flipped}>{back}</div>
        </div>
        <button type="button" className={styles.turn} aria-label={flipped ? 'Donor card, code side. Turn it over.' : `${who}. Turn it over to see the code.`} onClick={press}
          onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onPointerLeave={() => { leanX.set(0); leanY.set(0); }} />
      </div>
      {download && card && <Button variant="secondary" loading={busy} onClick={() => void save()}>Download card</Button>}
      {error && <p role="alert" className={styles.problem}>The picture could not be made. Try another browser.</p>}
      {flat && <div ref={copy} className={styles.copy} aria-hidden="true" inert><div className={`${styles.face} ${styles.front}`}>{front(false)}</div><div className={`${styles.face} ${styles.back}`}>{back}</div></div>}
    </div>
  );
}
