'use client';

import React, { useRef, useState } from 'react';
import Button from '@/components/Button/Button';
import { GroupChips } from '@/components/Chip/Chip';
import DonorCard from '@/components/DonorCard/DonorCard';
import Footer from '@/components/Footer/Footer';
import Bridge from '@/components/Landing/Bridge';
import Eight from '@/components/Landing/Eight';
import styles from '@/components/Landing/Landing.module.css';
import SceneGate, { useScene } from '@/components/Landing/SceneGate';
import { useEntrances, useFilm } from '@/components/Landing/useFilm';
import { ARCH, DROP } from '@/components/Logo/Logo';
import type { Group } from '@/lib/api';
import { hue } from '@/lib/blood';
import { ago, by, nice, plural, spoken } from '@/lib/format';
import { useOverview, useSession } from '@/lib/session';

/** One unit of blood, followed from a donor to a hospital. Everything can be read without the scene behind it. */
export default function LandingPage() {
  const { data, error, reload } = useOverview();
  const { me } = useSession();
  const root = useRef<HTMLDivElement>(null);
  const scene = useScene();
  const [group, setGroup] = useState<Group>('O+');
  useFilm(root, scene.film);
  useEntrances(root);

  const totals = data?.totals, requests = data?.requests.slice(0, 3);
  const respond = me?.role === 'donor' ? '/dashboard/donor#requests' : me ? '/dashboard' : '/login';

  return (
    <div ref={root} className={styles.landing} data-scene={scene.state} data-film={scene.film || undefined}>
      <SceneGate scene={scene} />
      <main id="main" tabIndex={-1} className={styles.main}>
        {/* 0. The drop */}
        <section className={styles.hero} data-act="drop" aria-label="BloodBridge">
          <h1 className={styles.headline}>Every Second <span>Counts.</span></h1>
          <div className={styles.lead}>
            <p>BloodBridge connects hospitals that need blood with a blood bank&apos;s stock, and with donors who can help.</p>
            <div className={styles.ctas}>
              <Button size="lg" magnetic href={me ? respond : '/register'}>{!me ? 'Become a donor' : me.role === 'donor' ? 'See who needs you' : 'Go to your work'}</Button>
              <Button size="lg" magnetic variant="outline" href={me ? '/dashboard' : '/login'}>{me ? 'Open dashboard' : 'Hospital portal'}</Button>
            </div>
          </div>
          <p className={styles.notice}><strong>This is a demonstration, not a blood bank.</strong> The people, hospitals and figures are invented. In an emergency in India, call <a href="tel:112">112</a>.</p>
        </section>

        {/* 1. The eight, 2. The bridge */}
        <Eight data={data} error={error} reload={reload} />
        <Bridge data={data} />

        {/* 3. The arrival */}
        <section id="requests" data-act="arrival" className={styles.arrival} aria-labelledby="waiting">
          <div className={styles.waiting}>
            <h2 id="waiting" data-rise="0">Someone is waiting on the other side.</h2>
            {requests?.map((r) => (
              <article key={r.id} className={styles.request}>
                <span className={styles.requestGroup} style={{ color: hue(r.blood_group) }}><span aria-hidden="true">{nice(r.blood_group)}</span><span className="sr">{spoken(r.blood_group)}</span></span>
                <div>
                  <h3>{plural(r.units, 'unit')} for {r.hospital}</h3>
                  <p><span data-level={r.urgency}>{r.urgency}</span>, {r.city}, {by(r.needed_by)}. Asked {ago(r.created_at)}.</p>
                </div>
                <Button size="sm" href={respond}>{me && me.role !== 'donor' ? 'Open' : 'Offer help'}</Button>
              </article>
            ))}
            {!requests && !error && [0, 1, 2].map((i) => <div key={i} className={styles.requestWaiting} />)}
            {requests?.length === 0 && <p className={styles.quiet}>No hospital is waiting for blood right now. New requests appear here by themselves.</p>}
            {!requests && error && <p className={styles.quiet}>Requests will appear here once the blood bank answers.</p>}
            <Button variant="link" arrow href="/emergency">{totals ? `See all ${plural(totals.open_requests, 'open request')}` : 'See all open requests'}</Button>
          </div>
          <svg className={`${styles.still} ${styles.stillMark}`} viewBox="0 0 64 64" aria-hidden="true"><path d={ARCH} /><path d={DROP} /></svg>
        </section>

        {/* 4. At rest */}
        <section className={styles.hold} aria-labelledby="hold">
          <div className={styles.holdCard}><DonorCard example={group} /></div>
          <div className={styles.holdWords}>
            <h2 id="hold" data-rise="0">Hold your card.</h2>
            <p data-rise="1">Every donor gets one. Choose a blood group, then press the card or drag it to turn it over.</p>
            <GroupChips label="Blood group on the card" className={styles.holdGroups} selected={group} onChoose={setGroup} />
          </div>
        </section>

        <section className={styles.promise} aria-label="Our promise">
          <blockquote data-rise="0">A hospital sees your name and number only after you offer to help it.</blockquote>
          <p>Besides the hospitals you choose, only blood bank staff can see them. Donors are never on the map or in a public figure.</p>
        </section>

        <section className={styles.totals} aria-label="Totals">
          <p>{totals ? <>So far <b>{plural(totals.donors, 'donor')}</b> and <b>{plural(totals.hospitals, 'hospital')}</b> have joined, <b>{plural(totals.donations, 'donation')}</b> came in, and <b>{plural(totals.fulfilled, 'request')}</b> {totals.fulfilled === 1 ? 'was' : 'were'} met.</> : error ? 'The totals are not available right now.' : 'Counting what has been given.'}</p>
        </section>

        <section className={styles.join} aria-labelledby="join">
          <svg viewBox="0 0 64 64" aria-hidden="true"><path d={ARCH} /><path d={DROP} /></svg>
          <h2 id="join" data-rise="0">Your blood type might be the rarest thing someone needs today.</h2>
          <div>
            <p>Each donation can help up to three people. Joining is free, and you can leave whenever you like.</p>
            <div className={styles.ctas}>
              <Button size="lg" magnetic href={me ? respond : '/register'}>{me ? 'Open dashboard' : 'Become a donor'}</Button>
              {!me && <Button size="lg" magnetic variant="outline" href="/login">Hospital sign in</Button>}
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
