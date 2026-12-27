'use client';

import React, { useEffect, useState } from 'react';
import TopNav from '@/components/TopNav/TopNav';
import Footer from '@/components/Footer/Footer';
import BloodTypeBadge from '@/components/BloodTypeBadge/BloodTypeBadge';
import InventoryBar from '@/components/InventoryBar/InventoryBar';
import ServerNotice from '@/components/Notice/Notice';
import type { Group } from '@/lib/api';
import { canGive, givers, receivers } from '@/lib/blood';
import { ago, GROUPS, nice, spoken } from '@/lib/format';
import { useOverview, useSession } from '@/lib/session';
import styles from './compatibility.module.css';

const cx = (...names: (string | false | undefined)[]) => names.filter(Boolean).join(' ');

/** Rows are patients and columns are donors, here and in every highlight below. */
export default function CompatibilityPage() {
  const { data, error, reload } = useOverview();
  const { me } = useSession();
  const [mode, setMode] = useState<'give' | 'receive'>('give');
  const [type, setType] = useState<Group>();
  const [over, setOver] = useState<{ patient?: Group; donor?: Group }>({});
  const [patient, setPatient] = useState<Group>('O-');
  const own = me?.blood_group;
  useEffect(() => { if (own) setType(own); }, [own]);

  const patientOn = (p: Group) => type && (mode === 'give' ? canGive(type, p) : p === type);
  const donorOn = (d: Group) => type && (mode === 'give' ? d === type : canGive(d, type));
  const list = type && (mode === 'give' ? receivers(type) : givers(type));

  return (
    <>
      <TopNav />
      <main id="main" tabIndex={-1} className={styles.page}>
        <div className={styles.container}>
          <div className={styles.header}><h1 className={styles.title}>Blood Compatibility Reference</h1><p className={styles.subtitle}>Who can give red cells to whom, by ABO and RhD group. Choose a group, or point at any square.</p></div>

          <div className={styles.selectorPanel}>
            <div className={styles.selectorRow}>
              <span id="iam" className={styles.selectorLabel}>I am blood type</span>
              <div className={styles.pillGroup} role="group" aria-labelledby="iam">{GROUPS.map((g) => <button key={g} aria-label={spoken(g)} aria-pressed={type === g} className={cx(styles.pill, type === g && styles.pillActive)} onClick={() => setType(type === g ? undefined : g)}>{nice(g)}</button>)}</div>
            </div>
            <div className={styles.selectorRow}>
              <span id="showme" className={styles.selectorLabel}>Show me</span>
              <div className={styles.modeToggle} role="group" aria-labelledby="showme">
                <button aria-pressed={mode === 'give'} onClick={() => setMode('give')} className={cx(styles.modeOption, mode === 'give' && styles.modeOptionActive)}>Who I can give to</button>
                <button aria-pressed={mode === 'receive'} onClick={() => setMode('receive')} className={cx(styles.modeOption, mode === 'receive' && styles.modeOptionActive)}>Who can give to me</button>
              </div>
            </div>
            <p className={styles.result} role="status">{type && list ? <>{mode === 'give' ? `${nice(type)} red cells suit` : `A ${nice(type)} patient can receive`} {list.map((g) => <BloodTypeBadge key={g} type={g} size="sm" />)}</> : 'Choose a blood group to light up its row or column.'}</p>
          </div>

          <section className={cx(styles.section, 'reveal')} aria-labelledby="matrix">
            <h2 id="matrix" className={styles.sectionTitle}>Interactive Compatibility Matrix</h2>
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

          <section className={cx(styles.section, 'reveal')} aria-labelledby="finder">
            <h2 id="finder" className={styles.sectionTitle}>What the Blood Bank Holds for a Patient</h2>
            <div className={styles.finderCard}>
              <div className={styles.finderRow}>
                <label htmlFor="patient" className={styles.finderText}>The patient&apos;s blood group is</label>
                <select id="patient" className={styles.selector} value={patient} onChange={(e) => setPatient(e.target.value as Group)}>{GROUPS.map((g) => <option key={g} value={g}>{nice(g)}</option>)}</select>
                {data && <span className={styles.total}>{data.groups.filter((g) => canGive(g.blood_group, patient)).reduce((n, g) => n + g.units, 0)} suitable units in stock</span>}
              </div>
              <ServerNotice error={error} waiting={!data} stale={!!data} retry={() => void reload()} />
              <div className={styles.compatibleGrid}>{data?.groups.filter((g) => canGive(g.blood_group, patient)).map((g) => <InventoryBar key={g.blood_group} bloodType={g.blood_group} units={g.units} maxCapacity={g.target} lastUpdated={g.changed_at ? ago(g.changed_at) : undefined} />)}</div>
            </div>
          </section>

          <section className={cx(styles.section, 'reveal')} aria-labelledby="notes">
            <h2 id="notes" className={styles.sectionTitle}>Beyond the Eight Groups</h2>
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
