'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { goTo } from '@/film/clock';
import type { Film as Engine } from '@/film/film';
import type { Group } from '@/lib/api';
import { canGive, hue } from '@/lib/blood';
import { ago, by, GROUPS, nice, plural, spoken } from '@/lib/format';
import { useOverview, useSession } from '@/lib/session';
import Button from '../Button/Button';
import Footer from '../Footer/Footer';
import { Bridge, Eight, Give, Inside, OneCell, Room, Tests, Touch } from './Chapters';
import styles from './Film.module.css';
import { useMode, useStage } from './useStage';

const base = process.env.NEXT_PUBLIC_BASE_PATH ?? '', KEPT = 'bloodbridge.group';
const CHAPTERS = [['Inside', 0], ['One cell', 1.45], ['Eight streams', 2.55], ['The touch', 3.42], ['The test', 4.5], ['The bridge', 5.45], ['Give', 7]] as const;
const step = (x: number, a: number, b: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** One picture for each chapter, drawn in Cycles. They are the film for everyone who can not or does not want to see it move. */
const Still = ({ n, alt, first = false }: { n: number; alt: string; first?: boolean }) => (
  <picture className={styles.still} data-still={n}>
    <source media="(max-aspect-ratio: 9/10)" srcSet={`${base}/film/chapter-${n}-tall.avif`} type="image/avif" />
    <source srcSet={`${base}/film/chapter-${n}.avif`} type="image/avif" />
    <img src={`${base}/film/chapter-${n}.webp`} alt={alt} width={1920} height={1080} decoding="async" loading={first ? 'eager' : 'lazy'} fetchPriority={first ? 'high' : 'auto'} />
  </picture>
);

/** The landing page: seven chapters in one shot, and then what is real and open now. */
export default function Film() {
  const { data, error, reload } = useOverview(), { me } = useSession();
  const [mode, setMode] = useMode(), [group, setGroup] = useState<Group>('O+'), [over, setOver] = useState<Group>(), [touched, setTouched] = useState(false), [picked, setPicked] = useState<number>(), [chapter, setChapter] = useState(0);
  const room = useRef<HTMLDivElement>(null), lanes = useRef<HTMLElement[]>([]), tests = useRef<HTMLElement[]>([]), seen = useRef({ chapter: 0, touched: false });
  const fail = useCallback(() => setMode('still'), [setMode]);

  // Read in every frame, in the same call as the words: names stay on their vessels, and the room opens
  const each = useCallback((p: number, film: Engine | null) => {
    const now = Math.max(0, CHAPTERS.findLastIndex((_, i) => p >= (i === 6 ? 6.3 : i - 0.06))); if (now !== seen.current.chapter) { seen.current.chapter = now; setChapter(now); }
    if (film) {
      const { story } = film_!; if (story.touched !== seen.current.touched) { seen.current.touched = story.touched; setTouched(story.touched); }
      if (p > 2.1 && p < 3) { film.lanes(film.phone() ? -14 : -9).forEach((l, i) => { const el = lanes.current[i]; if (el) { el.style.setProperty('--x', `${(l.x * 100).toFixed(2)}%`); el.style.setProperty('--w', `${(Math.max(l.w * 2, 0.03) * 100).toFixed(2)}%`); } }); }
      if (p > 4.1 && p < 5) tests.current.forEach((el, i) => { const [x, y] = film.onSeal(0.06 + i * 0.22, i % 2 ? -3.9 : 3.9); el.style.setProperty('--x', `${(x * 100).toFixed(2)}%`); el.style.setProperty('--y', `${(y * 100).toFixed(2)}%`); });
    }
    const r = room.current; if (r) {
      const open = step(p, 6.02, 6.12), away = 1 - (1 - Math.min(1, Math.max(0, (p - 6.06) / 0.84))) ** 1.5, on = Math.max(0, p - 6.5) / 0.5; r.style.visibility = open > 0 ? 'visible' : 'hidden'; r.style.opacity = open.toFixed(3);
      r.style.setProperty('--zoom', String((1 + 0.10 * (1 - on)) * Math.exp(2.1 * (1 - away) ** 1.5))); r.style.setProperty('--wall', String(1.14 + 0.5 * (1 - away) ** 1.6 - 0.09 * on)); r.style.setProperty('--level', String(0.40 + 0.60 * Math.min(1, Math.max(0, (p - 6.2) / 0.8)))); r.style.setProperty('--flood', String(1 - step(p, 6.08, 6.6)));
    }
  }, []);
  // It opens on a request the chosen group can answer, if there is one
  const request = picked ?? Math.max(0, data?.requests.slice(0, 6).findIndex((r) => canGive(group, r.blood_group)) ?? 0);
  const { track, stage, canvas, film, live, height } = useStage(mode, fail, each);

  useEffect(() => { const g = localStorage.getItem(KEPT) as Group | null; if (g && GROUPS.includes(g)) setGroup(g); }, []);
  useEffect(() => { if (me?.role === 'donor' && !localStorage.getItem(KEPT)) setGroup(me.blood_group); }, [me]);
  const choose = (g: Group) => { setGroup(g); localStorage.setItem(KEPT, g); };
  useEffect(() => { lanes.current = [...stage.current!.querySelectorAll<HTMLElement>('[data-lane]')]; tests.current = [...stage.current!.querySelectorAll<HTMLElement>('[data-test]')]; }, [stage]);
  // What the film has to know. It reads these numbers by itself, so nothing here waits for a frame
  useEffect(() => { let on = true; void (mode === 'film' ? import('@/film/film') : Promise.resolve(null)).then((m) => {
    if (!m || !on) return; film_ = m; const s = m.story; s.group = GROUPS.indexOf(group); s.over = over ? GROUPS.indexOf(over) : -1; s.lit = GROUPS.map((g) => !over || canGive(over, g));
    if (data) s.shares = GROUPS.map((g) => { const x = data.groups.find((k) => k.blood_group === g)!; return Math.min(1, x.units / x.target); }); s.crossing = !!data?.requests.length;
  }); return () => { on = false; }; }, [mode, group, over, data, request, live]);

  const touch = () => { if (film.current) film.current.touchAt(); else setTouched(true); }, restore = () => { film.current?.restore(); seen.current.touched = false; setTouched(false); };
  const hand = (e: React.PointerEvent) => { const f = film.current; if (!f || !stage.current) return; const b = stage.current.getBoundingClientRect(), x = (e.clientX - b.left) / b.width, y = (e.clientY - b.top) / b.height; f.stir.point(x, 1 - y); const inviting = f.p > 3.18 && f.p < 3.9; stage.current.dataset.touchable = inviting && f.onVessel(x, y) ? 'yes' : ''; if (inviting && !seen.current.touched && f.onVessel(x, y) && (e.type === 'pointerdown' || e.pointerType === 'mouse')) f.touchAt(x, y); };
  const totals = data?.totals, requests = data?.requests.slice(0, 3), respond = me?.role === 'donor' ? '/dashboard/donor#requests' : me ? '/dashboard' : '/login';

  return (
    <div className={styles.landing} data-scene={mode === 'still' ? 'still' : live ? 'live' : 'loading'} data-mode={mode} data-chapter-now={chapter + 1}>
      <main id="main" tabIndex={-1}>
        <div ref={track} className={styles.track} style={mode === 'film' ? { height } : undefined}>
          <div ref={stage} className={styles.stage} onPointerMove={hand} onPointerDown={hand} onPointerLeave={() => film.current?.stir.leave()}>
            {mode === 'film' && <canvas ref={canvas} className={styles.canvas} aria-hidden="true" />}
            <section className={styles.chapter} data-chapter="1" aria-labelledby="c1"><Still n={1} alt="" first /><Inside me={me} /></section>
            {mode === 'film' && <Room room={room} />}
            <section className={styles.chapter} data-chapter="2" aria-labelledby="c2"><Still n={2} alt="One red blood cell, close up, with small markers standing on its surface" /><OneCell group={group} choose={choose} /></section>
            <section className={styles.chapter} data-chapter="3" aria-labelledby="c3"><Still n={3} alt="Eight blood vessels side by side. Some are wide and full of cells, others narrow and nearly empty. The picture is an example" /><Eight data={data} error={error} reload={reload} group={group} choose={choose} over={over} point={setOver} /></section>
            <section className={styles.chapter} data-chapter="4" aria-labelledby="c4"><Still n={4} alt="Pale bacteria spreading between red cells inside a vessel" /><Touch touched={touched} touch={touch} restore={restore} /></section>
            <section className={styles.chapter} data-chapter="5" aria-labelledby="c5"><Still n={5} alt="A thin plane of light passing through a vessel. One stretch of it has been sealed off" /><Tests /></section>
            <section className={styles.chapter} data-chapter="6" aria-labelledby="c6"><Still n={6} alt="Red cells crossing the gap between two vessels in an arch" /><Bridge data={data} group={group} index={request} choose={setPicked} /></section>
            <section className={styles.chapter} data-chapter="7" aria-labelledby="c7"><Still n={7} alt="A blood bag hanging in a bright, calm room" /><Give data={data} error={error} me={me} group={group} /></section>
            {mode === 'film' && <nav className={styles.marker} aria-label="Chapters"><ol>{CHAPTERS.map(([name, p], i) => <li key={name}><button type="button" aria-current={i === chapter ? 'step' : undefined} onClick={() => goTo(p)}><span>{name}</span><i aria-hidden="true" /></button></li>)}</ol></nav>}
            {mode === 'film' && <button type="button" className={styles.skip} data-in={-1} data-out={6.2} onClick={() => goTo(7)}>Skip the story</button>}
          </div>
        </div>

        <div className={styles.after} data-light>
          <section id="requests" className={styles.waiting} aria-labelledby="waiting">
            <h2 id="waiting">Someone is waiting.</h2>
            <div>
              {requests?.map((r) => (
                <article key={r.id} className={styles.request}>
                  <span className={styles.requestGroup} style={{ '--c': hue(r.blood_group) } as React.CSSProperties}><span aria-hidden="true">{nice(r.blood_group)}</span><span className="sr">{spoken(r.blood_group)}</span></span>
                  <div><h3>{plural(r.units, 'unit')} for {r.hospital}</h3><p><span data-level={r.urgency}>{r.urgency}</span>, {r.city}, {by(r.needed_by)}. Asked {ago(r.created_at)}.</p></div>
                  <Button size="sm" variant="secondary" href={respond}>{me && me.role !== 'donor' ? 'Open' : 'Offer help'}</Button>
                </article>
              ))}
              {!requests && !error && [0, 1, 2].map((i) => <div key={i} className={styles.requestWaiting} />)}
              {requests?.length === 0 && <p>No hospital is waiting for blood right now. New requests appear here by themselves.</p>}
              {!requests && error && <p>Requests will appear here once the blood bank answers.</p>}
              <Button variant="link" arrow href="/emergency">{totals ? `See all ${plural(totals.open_requests, 'open request')}` : 'See all open requests'}</Button>
            </div>
          </section>
          <section className={styles.promise} aria-label="Our promise">
            <blockquote>A hospital sees your name and number only after you offer to help it.</blockquote>
            <p>Besides the hospitals you choose, only blood bank staff can see them. Donors are never on the map or in a public figure.</p>
          </section>
          <section className={styles.know} aria-labelledby="know">
            <h2 id="know">How we know</h2>
            <ul>
              <li><a href="https://dghs.mohfw.gov.in/bts.php">The five tests</a><p>In India every donation is screened for HIV, hepatitis B, hepatitis C, syphilis and malaria.</p></li>
              <li><a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC9141022/">Skin as a source</a><p>Bacteria on the donor&apos;s skin are a main source of contamination, so the arm is disinfected first.</p></li>
              <li><a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC2689061/">The first millilitres</a><p>Leading the first part of a donation aside keeps many of those bacteria out of the bag.</p></li>
              <li><a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC4037490/">Cells in the flow</a><p>Red cells crowd the middle of a vessel. White cells and platelets move towards the wall.</p></li>
            </ul>
            <p className={styles.fine}>In the film the flow is slower than life, and the markers and bacteria are larger. Touch and testing are separate things: a touch does not cause any of the five infections. <Link href="/compatibility">See who can give to whom</Link>.</p>
          </section>
        </div>
      </main>
      <Footer />
    </div>
  );
}
let film_: typeof import('@/film/film') | undefined;
