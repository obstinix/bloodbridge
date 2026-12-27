'use client';

import React, { useEffect, useState } from 'react';
import TopNav from '@/components/TopNav/TopNav';
import Footer from '@/components/Footer/Footer';
import Button from '@/components/Button/Button';
import ServerNotice from '@/components/Notice/Notice';
import { api, useApi, type Me, type RareGroup, type RareType } from '@/lib/api';
import { nice } from '@/lib/format';
import { useSession } from '@/lib/session';
import { useAction } from '@/lib/useAction';
import styles from './rare-blood.module.css';

const TYPES = [
  { type: 'bombay', name: 'Bombay (Oh)', color: 'var(--crimson)', freq: 'About 1 in 10,000 in India', source: 'https://www.ncbi.nlm.nih.gov/books/NBK2268', from: 'NCBI Bookshelf', desc: 'Red cells with no H antigen. It can look like group O in a simple test, but a person with it can only receive blood from another Bombay donor.' },
  { type: 'rhnull', name: 'Rh-null', color: 'var(--blood-a)', freq: 'About 1 in 6 million', source: 'https://omim.org/entry/268150', from: 'OMIM', desc: 'Red cells with no Rh antigens at all, sometimes called golden blood. Very few people in the world are known to have it.' },
  { type: 'AB-', name: 'AB\u2212', color: 'var(--blood-ab)', freq: 'About 1 in 200 in India', source: 'https://doi.org/10.1111/voxs.12576', from: 'Patidar and Dhiman, 2021', desc: 'The rarest of the eight usual groups. Patients can also receive A\u2212, B\u2212 and O\u2212 red cells.' },
  { type: 'B-', name: 'B\u2212', color: 'var(--blood-b)', freq: 'About 1 in 50 in India', source: 'https://doi.org/10.1111/voxs.12576', from: 'Patidar and Dhiman, 2021', desc: 'Group B is common in India, but the Rh-negative form is not. Patients can also receive O\u2212 red cells.' },
] as const;

/** Donors declare a type here. Staff confirm it with a test before it counts for anything. */
function Declare({ me, start }: { me: Me; start: RareType }) {
  const { refresh } = useSession();
  const { busy, error, run } = useAction();
  const [type, setType] = useState<RareType>(me.rare_type ?? start);
  useEffect(() => { if (!me.rare_type) setType(start); }, [start, me.rare_type]);
  const save = (rare_type: RareType | null) => void run(async () => { await api('PATCH', '/me', { rare_type }); await refresh(); });
  if (me.rare_type) return <>
    <p className={styles.state}>You are registered as <strong>{TYPES.find((t) => t.type === me.rare_type)?.name}</strong>. {me.rare_confirmed ? 'Blood bank staff have confirmed it.' : 'Blood bank staff will confirm it with a test at your next visit.'}</p>
    <Button variant="outline" loading={busy} onClick={() => save(null)}>Remove This</Button>
    {error && <p role="alert" className={styles.problem}>{error.message}</p>}
  </>;
  return <>
    <div className={styles.inputGroup}><label className={styles.label} htmlFor="rare">Rare type a laboratory told you about</label>
      <select id="rare" className={styles.select} value={type} onChange={(e) => setType(e.target.value as RareType)}><option value="bombay">Bombay (Oh)</option><option value="rhnull">Rh-null</option></select></div>
    <p className={styles.disclaimer}>Shown publicly only as a count for your city. A hospital sees your name and number only if you offer to help with its request.</p>
    <Button fullWidth loading={busy} onClick={() => save(type)}>Register This Type</Button>
    {error && <p role="alert" className={styles.problem}>{error.message}</p>}
  </>;
}

export default function RareBloodPage() {
  const { me } = useSession();
  const { data, error, reload } = useApi<{ types: RareGroup[]; few: number }>('/public/rare');
  const [start, setStart] = useState<RareType>('bombay');
  const [show, setShow] = useState('all');
  const [city, setCity] = useState('all');
  const go = (id: string) => document.getElementById(id)?.scrollIntoView();
  const count = (n: number | null) => (n === null ? `fewer than ${data!.few}` : String(n));
  const cities = [...new Set(data?.types.flatMap((t) => t.cities.map((c) => c.city)))].sort();
  const rows = data?.types.filter((t) => show === 'all' || t.type === show).map((t) => ({ ...t, cities: t.cities.filter((c) => city === 'all' || c.city === city) })).filter((t) => city === 'all' || t.cities.length);
  const ask = (t: RareGroup) => (t.type === 'bombay' || t.type === 'rhnull' ? `/dashboard/hospital/submit-request?rare=${t.type}` : `/dashboard/hospital/submit-request?group=${encodeURIComponent(t.type)}`);

  return (
    <>
      <TopNav />
      <main id="main" tabIndex={-1} className={styles.page}>
        <div className={styles.container}>
          <div className={styles.hero}>
            <h1 className={styles.heroTitle}>Rare Blood Types</h1>
            <p className={styles.heroDesc}>Some patients can only be helped by a handful of people. Donors with a rare type can say so here, and hospitals can see which cities they live in, never who they are.</p>
            <div className={styles.heroBtns}><Button onClick={() => go('declare')}>Register a Rare Type</Button><Button variant="outline" onClick={() => go('search')}>See Where Donors Are</Button></div>
          </div>
          <div className={`${styles.cardsGrid} stagger`}>
            {TYPES.map((t) => (
              <article key={t.type} className={`${styles.rareCard} reveal`} style={{ borderTop: `3px solid ${t.color}` }}>
                <svg className={styles.cardIcon} width="24" height="24" viewBox="0 0 24 24" fill="none" stroke={t.color} strokeWidth="2" aria-hidden="true"><path d="M12 2L2 12l10 10 10-10L12 2z" /></svg>
                <h2 className={styles.cardName}>{t.name}</h2>
                <span className={styles.cardFreq}>{t.freq}</span>
                <p className={styles.cardDesc}>{t.desc}</p>
                <a className={styles.source} href={t.source}>{t.type === 'AB-' || t.type === 'B-' ? 'Estimated from' : 'Source:'} {t.from}</a>
                {(t.type === 'bombay' || t.type === 'rhnull') && <button className={styles.cardLink} onClick={() => { setStart(t.type); go('declare'); }}>Register this type →</button>}
              </article>
            ))}
          </div>
          <div className={styles.registryLayout}>
            <section id="declare" className={styles.panel} aria-labelledby="declare-title">
              <h2 id="declare-title" className={styles.panelTitle}>Register a Rare Type</h2>
              {me?.role === 'donor' ? <Declare me={me} start={start} /> : me ? <p className={styles.state}>Only donor accounts can declare a blood type.</p> : <>
                <p className={styles.state}>You need a donor account first, so staff can confirm your type and a hospital can reach you if you offer to help.</p>
                <div className={styles.heroBtns}><Button href="/register">Become a Donor</Button><Button variant="outline" href="/login">Sign In</Button></div>
              </>}
              <p className={styles.disclaimer}>AB−, B−, A− and O− donors need no extra step. Your blood group already counts.</p>
            </section>
            <section id="search" className={styles.panel} aria-labelledby="search-title">
              <h2 id="search-title" className={styles.panelTitle}>Donors by City</h2>
              <div className={styles.searchRow}>
                <select aria-label="Type" className={styles.select} value={show} onChange={(e) => setShow(e.target.value)}><option value="all">All Types</option>{data?.types.map((t) => <option key={t.type} value={t.type}>{nice(t.name)}</option>)}</select>
                <select aria-label="City" className={styles.select} value={city} onChange={(e) => setCity(e.target.value)}><option value="all">All Cities</option>{cities.map((c) => <option key={c}>{c}</option>)}</select>
              </div>
              <ServerNotice error={error} waiting={!data} stale={!!data} retry={() => void reload()} />
              <div className={styles.resultsList}>
                {rows?.map((t) => (
                  <div key={t.type} className={styles.resultCard}>
                    <div className={styles.resultInfo}>
                      <h3 className={styles.resultName}>{nice(t.name)}</h3>
                      <p className={styles.resultMeta}>{t.donors === 0 ? 'No donor registered yet' : <><strong>{count(t.donors)}</strong> {t.donors === 1 ? 'donor' : 'donors'}{t.confirmed !== null && (t.confirmed ? ', at least one confirmed by staff' : ', not yet confirmed by staff')}</>}</p>
                      {t.cities.length > 0 && <ul className={styles.cities}>{t.cities.map((c) => <li key={c.city}>{c.city} <span>{count(c.donors)}</span></li>)}</ul>}
                    </div>
                    {me?.role === 'hospital' && <Button variant="outline" size="sm" href={ask(t)}>Request This</Button>}
                  </div>
                ))}
                {rows?.length === 0 && <p className={styles.state}>No donor with these types in {city}.</p>}
              </div>
              <p className={styles.disclaimer}>Small numbers are shown as “fewer than {data?.few ?? 3}”, so nobody can be recognised. Hospitals reach donors by sending a request.</p>
            </section>
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}
