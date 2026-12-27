'use client';

import React from 'react';
import Link from 'next/link';
import TopNav from '@/components/TopNav/TopNav';
import Button from '@/components/Button/Button';
import BloodInventoryGrid from '@/components/BloodInventoryGrid/BloodInventoryGrid';
import RequestCard from '@/components/RequestCard/RequestCard';
import ServerNotice from '@/components/Notice/Notice';
import Count from '@/components/Count/Count';
import { REFRESH_SECONDS, type Group } from '@/lib/api';
import { ago, by, nice, plural, spoken, time } from '@/lib/format';
import { useOverview, useSession } from '@/lib/session';
import styles from './page.module.css';

const HUE = { O: 'var(--crimson-text)', A: 'var(--blood-a)', B: 'var(--blood-b)', AB: 'var(--blood-ab)' };
/** The order of the groups is from Patidar and Dhiman (2021), linked below the cards. Who gives to whom is in backend/bloodbridge/rules.py. */
const BLOOD_TYPES: { type: Group; label: string; note: string }[] = [
  { type: 'O-', label: 'Universal Donor', note: 'Red cells suit all types' },
  { type: 'O+', label: 'Most Common in India', note: 'Gives to every Rh-positive type' },
  { type: 'B+', label: 'Close Second', note: 'Gives to B+, AB+' },
  { type: 'B-', label: 'Rare', note: 'Gives to B, AB types' },
  { type: 'A+', label: 'Common', note: 'Gives to A+, AB+' },
  { type: 'A-', label: 'Rare', note: 'Gives to A, AB types' },
  { type: 'AB+', label: 'Universal Recipient', note: 'Receives all types' },
  { type: 'AB-', label: 'Rarest Type', note: 'Gives to AB types' },
];

const STEPS = [
  { title: 'Register', href: '/register', link: 'Register now →', icon: <><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" /></>,
    text: 'Join as a donor or a hospital. Donors share a blood group and a city, never an address. An administrator confirms each hospital before it can ask.' },
  { title: 'Match', href: '/compatibility', link: 'See compatibility →', icon: <><circle cx="11" cy="11" r="8" /><path d="m21 21-4.35-4.35" /></>,
    text: 'A request is checked against the blood bank’s stock and against donors whose group is suitable and who have rested long enough, nearest city first.' },
  { title: 'Donate', href: '/dashboard/donor', link: 'Start donating →', icon: <path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z" />,
    text: 'Choose a request and offer to help. Only then does that hospital see your name and number. Staff record the donation, and the stock goes up.' },
];

function Connector() {
  return <div className={styles.stepConnector} aria-hidden="true"><svg width="40" height="2" viewBox="0 0 40 2"><line x1="0" y1="1" x2="40" y2="1" stroke="var(--hairline-strong)" strokeWidth="1" strokeDasharray="4 4" /></svg></div>;
}

export default function LandingPage() {
  const { data, error, live, updatedAt, reload } = useOverview();
  const { me } = useSession();
  const groups = data?.groups;
  const critical = groups?.filter((g) => g.level === 'critical').length;
  const units = groups?.reduce((sum, g) => sum + g.units, 0);
  const totals = data?.totals;
  const requests = data?.requests.slice(0, 3);
  const portal = me ? { href: '/dashboard', label: 'Open Dashboard →' } : { href: '/login', label: 'Hospital Portal →' };
  const respond = me?.role === 'donor' ? '/dashboard/donor#requests' : me ? '/dashboard' : '/login';

  return (
    <div className={styles.container}>
      <TopNav />
      <main id="main" tabIndex={-1}>
        {/* ═══ HERO ═══ */}
        <section className={styles.hero}>
          <div className={styles.hexGrid} aria-hidden="true" />
          <div className={styles.lineCanvas} aria-hidden="true">
            <svg viewBox="0 0 1440 700" preserveAspectRatio="xMidYMid slice">
              <path className={styles.flowLine} d="M -120 160 H 240 L 280 190 H 480 L 520 160 H 840 L 880 190 H 1100 L 1140 160 H 1560" style={{ animationDuration: '9s' }} />
              <circle className={styles.flowDot} cx="260" cy="175" r="2.5" />
              <path className={styles.flowLine} d="M -200 280 H 160 L 200 310 H 380 L 420 280 H 700 L 740 310 H 980 L 1020 280 H 1340 L 1380 310 H 1640" style={{ animationDuration: '7s', animationDelay: '1.5s', strokeWidth: '0.75' }} />
              <circle className={styles.flowDot} cx="180" cy="295" r="2" style={{ animationDelay: '1.5s', animationDuration: '2.5s' }} />
              <path className={styles.flowLine} d="M -80 350 H 300 L 360 390 H 560 L 620 350 H 920 L 980 390 H 1180 L 1240 350 H 1560" style={{ animationDuration: '11s', animationDelay: '3s', strokeWidth: '1.5' }} />
              <circle className={styles.flowDot} cx="1210" cy="370" r="3" style={{ animationDelay: '3s', animationDuration: '1.8s' }} />
              <path className={styles.flowLineFaint} d="M -160 430 H 200 L 240 450 H 460 L 500 430 H 780 L 820 450 H 1060 L 1100 430 H 1460" style={{ animationDuration: '6s', animationDelay: '0.8s' }} />
              <path className={styles.flowLineFaint} d="M -100 530 H 180 L 220 510 H 500 L 540 530 H 820 L 860 510 H 1100 L 1140 530 H 1560" style={{ animationDuration: '14s', animationDelay: '2.2s' }} />
            </svg>
          </div>

          <div className={styles.heroContent}>
            <div className={styles.heroBadge}>
              <span className={styles.heroBadgeDot} />
              {live ? <span>Live Emergency Network <time className={styles.heroBadgeTime}>{time(updatedAt!)}</time></span> : 'Emergency Blood Network'}
            </div>
            <h1 className={styles.headline}>Every Second<br /><span className={styles.headlineCrimson}>Counts.</span></h1>
            <p className={styles.subHeadline}>BloodBridge connects hospitals that need blood with a blood bank&apos;s stock, and with donors who can help.</p>
            <div className={styles.ctaRow}>
              {me ? <Button size="lg" href={respond}>{me.role === 'donor' ? 'See Who Needs You' : 'Go to Your Work'}</Button> : <Button size="lg" href="/register">Become a Donor</Button>}
              <Button variant="outline" size="lg" href={portal.href}>{portal.label}</Button>
            </div>
            <dl className={styles.heroMeta}>
              <div className={styles.heroMetaItem}><dd className={styles.heroMetaValue}><Count value={critical} duration={700} /></dd><dt className={styles.heroMetaLabel}>{critical === 1 ? 'Blood Type Critical' : 'Blood Types Critical'}</dt></div>
              <div className={styles.heroMetaDivider} />
              <div className={styles.heroMetaItem}><dd className={styles.heroMetaValue}><Count value={units} duration={900} /></dd><dt className={styles.heroMetaLabel}>Units Available</dt></div>
              <div className={styles.heroMetaDivider} />
              <div className={styles.heroMetaItem}><dd className={styles.heroMetaValue}><Count value={totals?.open_requests} duration={700} /></dd><dt className={styles.heroMetaLabel}>Open Requests</dt></div>
            </dl>
          </div>

          {/* The list is repeated so the loop has no gap. Only the first copy is read aloud. */}
          <div className={styles.ticker} role="group" aria-label="Blood stock">
            <div className={styles.tickerLabel}>{live ? 'LIVE' : 'STOCK'}</div>
            <div className={styles.tickerScroll}>
              {groups ? (
                <div className={styles.tickerTrack}>
                  {[0, 1, 2, 3].map((copy) => (
                    <ul key={copy} className={styles.tickerCopy} aria-hidden={copy > 0 || undefined}>
                      {groups.map((g) => (
                        <li key={g.blood_group} className={styles.tickerItem}>
                          <span className={g.level === 'critical' ? styles.tickerDotCritical : g.level === 'low' ? styles.tickerDotWarn : styles.tickerDotOk} />
                          <span className={styles.tickerType}><span aria-hidden="true">{nice(g.blood_group)}</span><span className="sr">{spoken(g.blood_group)}</span></span>
                          <span className={styles.tickerUnits} key={g.units}>{plural(g.units, 'unit')}</span>
                          {g.level === 'critical' && <span className={styles.tickerCritical}>CRITICAL</span>}
                        </li>
                      ))}
                    </ul>
                  ))}
                </div>
              ) : <p className={styles.tickerItem}>{error ? 'Stock levels are not available right now' : 'Reading stock levels'}</p>}
            </div>
          </div>
        </section>

        {/* ═══ REAL TOTALS ═══ */}
        <section className={styles.impactStrip} aria-label="Totals">
          <dl className={styles.impactInner}>
            {([['Registered Donors', totals?.donors], ['Confirmed Hospitals', totals?.hospitals], ['Donations Received', totals?.donations], ['Requests Fulfilled', totals?.fulfilled]] as const).map(([label, value], i) => (
              <React.Fragment key={label}>
                {i > 0 && <div className={styles.impactDivider} />}
                <div className={styles.impactItem}><dd className={styles.impactValue}><Count value={value} duration={1800} /></dd><dt className={styles.impactLabel}>{label}</dt></div>
              </React.Fragment>
            ))}
          </dl>
          <p className={styles.demoNote}><strong>This is a demonstration, not a blood bank.</strong> The people, hospitals and figures are invented. In an emergency in India, call <a href="tel:112">112</a>.</p>
        </section>

        {/* ═══ THE PROCESS ═══ */}
        <section className={styles.howItWorks}>
          <div className={styles.sectionHeader}>
            <span className={styles.sectionLabel}>The Process</span>
            <h2 className={styles.sectionTitle}>From Alert to Arrival</h2>
            <p className={styles.sectionDesc}>Three steps stand between a shortage and the blood a patient needs.</p>
          </div>
          <div className={`${styles.stepsRow} stagger`}>
            {STEPS.map((s, i) => (
              <React.Fragment key={s.title}>
                {i > 0 && <Connector />}
                <div className={`${styles.stepCard} reveal`}>
                  <div className={styles.stepIcon}><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">{s.icon}</svg></div>
                  <div className={styles.stepNum} data-number={`0${i + 1}`} />
                  <h3 className={styles.stepTitle}>{s.title}</h3>
                  <p className={styles.stepDesc}>{s.text}</p>
                  <Link href={s.href} className={styles.stepLink}>{s.link}</Link>
                </div>
              </React.Fragment>
            ))}
          </div>
        </section>

        {/* ═══ STOCK ═══ */}
        <section id="stock" className={styles.inventorySection}>
          <div className={`${styles.inventorySplit} reveal`}>
            <div className={styles.inventoryLeft}>
              <div>
                <span className={styles.sectionLabel}>Current Availability</span>
                <h2 className={styles.sectionTitle}>Know Before You Need It.</h2>
                <p className={styles.sectionDesc}>What the blood bank holds, against the level it aims for. Checked every {REFRESH_SECONDS} seconds while you are here.</p>
              </div>
              <div className={styles.inventoryLegend}>
                {[['critical', 'Critical (20% of target or less)'], ['low', 'Low (40% or less)'], ['adequate', 'Adequate'], ['surplus', 'Well stocked (over 70%)']].map(([level, label]) => (
                  <span key={level} className={styles.legendItem}><span className={styles.legendDot} style={{ background: `var(--status-${level})` }} />{label}</span>
                ))}
              </div>
              <div><Button variant="outline" href={me?.role === 'hospital' ? '/dashboard/hospital/submit-request' : portal.href}>Request Emergency Blood →</Button></div>
            </div>
            <div className={styles.inventoryRight}>
              <ServerNotice error={error} waiting={!data} stale={!!data} retry={() => void reload()} />
              <BloodInventoryGrid inventory={groups?.map((g) => ({ bloodType: g.blood_group, units: g.units, maxCapacity: g.target, lastUpdated: g.changed_at ? ago(g.changed_at) : 'no movement yet' }))} />
            </div>
          </div>
        </section>

        {/* ═══ OPEN REQUESTS ═══ */}
        <section id="requests" className={styles.requestsSection}>
          <div className={styles.sectionHeader}>
            <span className={styles.sectionLabel}>Open Requests</span>
            <h2 className={styles.sectionTitle}>Active Emergency Demands</h2>
            <p className={styles.sectionDesc}>Every card is a hospital waiting for blood, most urgent first. Sign in as a donor to offer your help.</p>
          </div>
          <div className={`${styles.requestsGrid} stagger`}>
            {!requests && !error && [0, 1, 2].map((i) => <div key={i} className={styles.cardSkeleton} />)}
            {requests?.map((r) => (
              <div key={r.id} className="reveal">
                <RequestCard id={r.id} bloodType={r.blood_group} unitsNeeded={r.units} urgency={r.urgency} hospital={r.hospital} location={`${r.city}, ${by(r.needed_by)}`} postedAt={ago(r.created_at)}>
                  <Button size="sm" href={respond}>{me && me.role !== 'donor' ? 'Open' : 'Offer Help'}</Button>
                </RequestCard>
              </div>
            ))}
          </div>
          {requests?.length === 0 && <p className={styles.quiet}>No hospital is waiting for blood right now. New requests appear here by themselves.</p>}
          {!requests && error && <p className={styles.quiet}>Requests will appear here once the blood bank answers.</p>}
          <div className={styles.requestsFooter}>
            <p className={styles.requestsFooterNote}>{totals && requests ? `Showing ${requests.length} of ${plural(totals.open_requests, 'open request')}.${me ? '' : ' Sign in to respond.'}` : ''}</p>
            <Button href="/emergency">View All Requests →</Button>
          </div>
        </section>

        {/* ═══ BLOOD TYPES ═══ */}
        <section className={styles.awarenessSection}>
          <div className={styles.sectionHeader}>
            <span className={styles.sectionLabel}>Blood Type Guide</span>
            <h2 className={styles.sectionTitle}>Your Type. Your Impact.</h2>
            <p className={styles.sectionDesc}>Every blood type has a role. About 6 in 100 donors in India are Rh-negative, so those groups run short first.</p>
          </div>
          <div className={`${styles.awarenessGrid} stagger`}>
            {BLOOD_TYPES.map(({ type, label, note }) => {
              const color = HUE[type.slice(0, -1) as keyof typeof HUE];
              return (
                <Link key={type} href="/compatibility" className={`${styles.awarenessCard} reveal`} style={{ '--hue': color } as React.CSSProperties}>
                  <span className={styles.awarenessType}><span aria-hidden="true">{nice(type)}</span><span className="sr">{spoken(type)}</span></span>
                  <span className={styles.awarenessCardBody}><span className={styles.awarenessCardLabel}>{label}</span><span className={styles.awarenessCardNote}>{note}</span></span>
                </Link>
              );
            })}
          </div>
          <div className={styles.awarenessCta}>
            <Button variant="outline" href="/compatibility">Full Compatibility Matrix →</Button>
            <p className={styles.source}>How common each group is: <a href="https://doi.org/10.1111/voxs.12576">a review of 1.43 million donors in India</a>.</p>
          </div>
        </section>

        {/* ═══ OUR PROMISE ═══ */}
        <section className={styles.proofSection}>
          <figure className={`${styles.proofTestimonial} reveal`}>
            <blockquote className={styles.testimonialText}>A hospital sees your name and number only after you offer to help it.</blockquote>
            <figcaption className={styles.testimonialAuthor}>
              <div className={styles.testimonialAvatar} aria-hidden="true"><svg width="20" height="20" viewBox="0 0 24 24" fill="var(--crimson-text)"><path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z" /></svg></div>
              <div className={styles.testimonialMeta}><span className={styles.testimonialName}>The BloodBridge promise</span><span className={styles.testimonialRole}>Besides hospitals you offer to help, only blood bank staff can see them</span></div>
            </figcaption>
          </figure>
          {!!data?.hospitals.length && (
            <div className={styles.partnerStrip}>
              <span className={styles.partnerLabel}>{data.demo ? 'Hospitals in this demonstration, all invented' : 'Confirmed hospitals'}</span>
              <ul className={styles.partnerLogos}>{data.hospitals.slice(0, 8).map((name) => <li key={name} className={styles.partnerName}>{name.replace(' (demo)', '')}</li>)}</ul>
            </div>
          )}
        </section>

        {/* ═══ CALL TO ACTION ═══ */}
        <section className={styles.ctaBand}>
          <div className={styles.ctaBandInner}>
            <div className={styles.ctaBandLeft}>
              <span className={styles.sectionLabel} style={{ color: 'var(--crimson-text)' }}>Ready to help?</span>
              <h2 className={styles.ctaHeadline}>Your blood type might be the rarest thing someone needs today.</h2>
              <p className={styles.ctaSubtext}>Each donation can help up to three people. Register once, then choose which requests to answer.</p>
            </div>
            <div className={styles.ctaBandRight}>
              <Button size="lg" href={me ? respond : '/register'} fullWidth>{me ? 'Open Dashboard' : 'Become a Donor'}</Button>
              {!me && <Button variant="outline" size="lg" href="/login" fullWidth>Hospital Sign In</Button>}
              <div className={styles.ctaBandNote}>Free to join. Leave whenever you like.</div>
            </div>
          </div>
        </section>
      </main>

      {/* ═══ FOOTER ═══ */}
      <footer className={styles.footer}>
        <div className={styles.footerTop}>
          <div className={styles.footerBrand}>
            <div className={styles.footerLogo}><svg width="20" height="20" viewBox="0 0 24 24" fill="var(--crimson)" aria-hidden="true"><path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z" /></svg><span><em>Blood</em>Bridge</span></div>
            <p className={styles.footerTagline}>Emergency blood response.<br />Every second counts.</p>
            <div className={styles.footerSocials}>
              <a href="https://github.com/obstinix/bloodbridge" aria-label="Source code on GitHub"><svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.531 1.032 1.531 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.02 10.02 0 0 0 22 12.017C22 6.484 17.522 2 12 2z" /></svg></a>
            </div>
          </div>
          <nav className={styles.footerLinks} aria-label="Footer">
            {([
              ['For Donors', [['Become a Donor', '/register'], ['Digital Donor Card', '/donor-card'], ['Impact Tracker', '/dashboard/donor/impact'], ['Schedule Donation', '/dashboard/donor/schedule'], ['Compatibility Guide', '/compatibility']]],
              ['For Hospitals', [['Hospital Portal', '/login'], ['Submit Request', '/dashboard/hospital/submit-request'], ['Blood Inventory', '/inventory'], ['Hospital Map', '/map'], ['Embed Widget', '/widget']]],
              ['Explore', [['Leaderboard', '/leaderboard'], ['Rare Blood', '/rare-blood'], ['Assistant', '/chatbot'], ['Open Requests', '/emergency']]],
            ] as const).map(([title, links]) => (
              <div key={title} className={styles.footerCol}><h3>{title}</h3><ul>{links.map(([label, href]) => <li key={href}><Link href={href}>{label}</Link></li>)}</ul></div>
            ))}
          </nav>
        </div>
        <div className={styles.footerBottom}>
          <span>© 2026 BloodBridge</span>
          <span>Built with precision by <a href="https://github.com/obstinix" style={{ color: 'var(--crimson-text)', textDecoration: 'underline', textUnderlineOffset: 3 }}>obstinix</a></span>
          <span className={styles.footerRules}>Donor rules: National Blood Transfusion Council, India</span>
        </div>
      </footer>
    </div>
  );
}
