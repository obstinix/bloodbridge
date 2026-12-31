'use client';

import React, { useEffect, useState } from 'react';
import Footer from '@/components/Footer/Footer';
import BloodTypeBadge from '@/components/BloodTypeBadge/BloodTypeBadge';
import { Choices, GroupChips } from '@/components/Chip/Chip';
import BloodBags from '@/components/graphs/BloodBags';
import Reel from '@/components/Film/Reel';
import Ribbons from '@/components/graphs/Ribbons';
import ServerNotice from '@/components/Notice/Notice';
import type { Shot } from '@/film/shots';
import type { Group } from '@/lib/api';
import { canGive, givers, receivers } from '@/lib/blood';
import { GROUPS, nice, spoken } from '@/lib/format';
import { useOverview, useSession } from '@/lib/session';
import styles from './compatibility.module.css';

/** What stands on the membrane of a cell of this group. */
const carries = (g: Group) => { const has = [g.includes('A') && 'A', g.includes('B') && 'B', g.includes('+') && 'RhD'].filter(Boolean); return has.length ? `Its cells carry ${has.length === 3 ? 'A, B and RhD' : has.join(' and ')}. A patient without ${has.length > 1 ? 'all of them' : 'it'} would react against ${has.length > 1 ? 'the ones they lack' : 'it'}.` : 'Its cells carry none of the three markers, so nobody reacts against them.'; };
const cx = (...names: (string | false | undefined)[]) => names.filter(Boolean).join(' ');

const ALL: [number, number, number, number] = [0, 0, 1, 1];
const CLOSE: Shot[] = [1.4, 1.6].map((p) => ({ p, at: [0, 0, -11], side: -0.3, rise: 0.08, size: [1.25, 1.12], lens: 80, open: 0.05, wide: ALL, phone: ALL, fit: true }));
/** Rows are patients and columns are donors, here and in every highlight below. */
export default function CompatibilityPage() {
  const { data, error, reload } = useOverview();
  const { me } = useSession();
  const [mode, setMode] = useState<'give' | 'receive'>('give');
  const [type, setType] = useState<Group>();
  const [over, setOver] = useState<{ patient?: Group; donor?: Group }>({});
  const [patient, setPatient] = useState<Group>('O-');
  useEffect(() => { let on = true; void import('@/film/film').then(({ story }) => { if (on) story.group = Math.max(0, GROUPS.indexOf(type ?? 'O-')); }); return () => { on = false; }; }, [type]);
  const own = me?.blood_group;
  useEffect(() => { if (own) setType(own); }, [own]);

  const patientOn = (p: Group) => type && (mode === 'give' ? canGive(type, p) : p === type);
  const donorOn = (d: Group) => type && (mode === 'give' ? d === type : canGive(d, type));
  const list = type && (mode === 'give' ? receivers(type) : givers(type));

  return (
    <>
      <main id="main" tabIndex={-1} className={styles.page}>
        <div className={styles.container}>
          <div className={styles.hero}>
            <div className={styles.cell}><Reel p={1.5} still="flow" className={styles.reel} light shots={CLOSE} /><img src={`${process.env.NEXT_PUBLIC_BASE_PATH ?? ''}/film/cells-${(type ?? 'O-').replace('-', 'n').replace('+', 'p').toLowerCase()}.webp`} alt="" width={248} height={400} className={styles.cells} /></div>
            <div className={styles.choose}>
              <h1 className={styles.title}>Who can give to whom</h1>
              <div className={styles.selectorRow}>
                <span id="iam" className={styles.selectorLabel}>I am blood type</span>
                <GroupChips labelledby="iam" className={styles.pick} selected={type} onChoose={(g) => setType(type === g ? undefined : g)} />
              </div>
              <Choices look="box" label="Show me" options={[['give', 'Who I can give to'], ['receive', 'Who can give to me']]} value={mode} onChange={setMode} />
              <div className={styles.result} role="status">{type && list ? <><p>{mode === 'give' ? `${nice(type)} red cells suit` : `A ${nice(type)} patient can receive`}</p><p className={styles.suits}>{list.map((g) => <BloodTypeBadge key={g} type={g} size="lg" />)}</p><p className={styles.carries}>{carries(type)}</p></> : <p>Choose a blood group to see its cell, its markers, and who it suits.</p>}</div>
            </div>
          </div>

          <section className={cx(styles.section, 'reveal')} aria-labelledby="matrix">
            <h2 id="matrix" className={styles.sectionTitle}>The whole table</h2>
            <div className={styles.matrixWrapper} tabIndex={0} role="group" aria-label="Matrix, can be scrolled sideways">
              <table className={styles.matrixTable} onMouseLeave={() => setOver({})}>
                <thead><tr>
                  <th className={styles.th} scope="col"><div className={styles.thLabel}>Patient \ Donor</div></th>
                  {GROUPS.map((d) => <th key={d} scope="col" onMouseEnter={() => setOver({ donor: d })} className={cx(styles.th, over.donor === d && styles.highlightHovered, donorOn(d) && styles.selectorColHighlight)}><BloodTypeBadge type={d} size="sm" /></th>)}
                </tr></thead>
                <tbody>{GROUPS.map((p) => (
                  <tr key={p}>
                    <th scope="row" onMouseEnter={() => setOver({ patient: p })} className={cx(styles.td, styles.th, over.patient === p && styles.highlightHovered, patientOn(p) && styles.selectorRowHighlight)}><BloodTypeBadge type={p} size="sm" /></th>
                    {GROUPS.map((d) => {
                      const ok = canGive(d, p);
                      return (
                        <td key={d} onMouseEnter={() => setOver({ patient: p, donor: d })} className={cx(styles.td, ok ? styles.cellCompatible : styles.cellIncompatible, (over.patient === p || over.donor === d) && styles.highlightHovered, patientOn(p) && donorOn(d) && styles.selectorCellMatch)}>
                          <span aria-hidden="true">{ok ? '✓' : '✗'}</span><span className="sr">{ok ? 'Yes' : 'No'}</span>
                          <div className={styles.cellTooltip} aria-hidden="true">{nice(p)} patient {ok ? 'can' : 'cannot'} receive {nice(d)}</div>
                        </td>
                      );
                    })}
                  </tr>
                ))}</tbody>
              </table>
            </div>
          </section>

          <section className={styles.section} aria-labelledby="ribbons">
            <h2 id="ribbons" className={styles.sectionTitle}>Where today&apos;s stock could go</h2>
            {data && <Ribbons groups={data.groups} chosen={type && { side: mode === 'give' ? 'give' : 'take', group: type }} />}
          </section>

          <section className={cx(styles.section, 'reveal')} aria-labelledby="finder">
            <h2 id="finder" className={styles.sectionTitle}>What the blood bank holds for a patient</h2>
            <div className={styles.finderCard}>
              <div className={styles.finderRow}>
                <label htmlFor="patient" className={styles.finderText}>The patient&apos;s blood group is</label>
                <select id="patient" className={styles.selector} value={patient} onChange={(e) => setPatient(e.target.value as Group)}>{GROUPS.map((g) => <option key={g} value={g}>{nice(g)}</option>)}</select>
                {data && <span className={styles.total}>{data.groups.filter((g) => canGive(g.blood_group, patient)).reduce((n, g) => n + g.units, 0)} suitable units in stock</span>}
              </div>
              <ServerNotice error={error} waiting={!data} stale={!!data} retry={() => void reload()} />
              {data && <BloodBags sortable={false} groups={data.groups.filter((g) => canGive(g.blood_group, patient))} />}
            </div>
          </section>

          <section className={cx(styles.section, 'reveal')} aria-labelledby="notes">
            <h2 id="notes" className={styles.sectionTitle}>Beyond the eight groups</h2>
            <div className={styles.notesGrid}>
              <div className={styles.noteCard}><h3 className={styles.noteCardTitle}>Cross-matching</h3><p className={styles.noteCardDesc}>This table is a first check. The laboratory always tests the donor&apos;s cells against the patient&apos;s own blood before a transfusion.</p></div>
              <div className={styles.noteCard} style={{ borderLeftColor: 'var(--crimson)' }}><h3 className={styles.noteCardTitle}>Other antigens</h3><p className={styles.noteCardDesc}>Red cells also carry antigens such as Kell and the other Rh antigens (C, c, E and e). They matter most for people who need transfusions again and again.</p></div>
              <div className={styles.noteCard} style={{ borderLeftColor: 'var(--status-adequate)' }}><h3 className={styles.noteCardTitle}>Plasma is the other way round</h3><p className={styles.noteCardDesc}>For plasma, AB is the group that can be given to everyone, and O is given only to O. BloodBridge deals with red cells.</p></div>
            </div>
          </section>
        </div>
      </main>
      <Footer />
    </>
  );
}
