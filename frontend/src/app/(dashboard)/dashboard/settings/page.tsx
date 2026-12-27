'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import Button from '@/components/Button/Button';
import Confirm from '@/components/Confirm/Confirm';
import Field, { Form } from '@/components/Field/Field';
import { api, token, useApi, type Centres, type Group, type Me } from '@/lib/api';
import { GROUPS, nice, plural, spoken } from '@/lib/format';
import { useSession } from '@/lib/session';
import { useAction } from '@/lib/useAction';
import styles from './settings.module.css';

const REACH = [[50, 'Up to 50 km, about my own city'], [250, 'Up to 250 km'], [500, 'Up to 500 km'], [1000, 'Up to 1,000 km'], [0, 'Any distance']] as const;

function Saved({ at }: { at: number }) { return at ? <span key={at} role="status" className={styles.saved}>✓ Saved</span> : null; }

/** Moves and saves at once, and goes back if the server refuses. */
function Toggle({ label, desc, on, field }: { label: string; desc: string; on: boolean; field: string }) {
  const { refresh } = useSession();
  const { busy, error, run } = useAction();
  const [asked, setAsked] = useState<boolean>();
  const change = async (value: boolean) => {
    setAsked(value);
    await run(async () => { await api('PATCH', '/me', { [field]: value }); await refresh(); });
    setAsked(undefined);
  };
  return (
    <div className={styles.toggleRow}>
      <div className={styles.toggleMeta}><span className={styles.toggleLabel} id={`${field}-label`}>{label}</span><span className={styles.toggleDesc} id={`${field}-desc`}>{error ? error.message : desc}</span></div>
      <label className={styles.switch}><input type="checkbox" role="switch" aria-labelledby={`${field}-label`} aria-describedby={`${field}-desc`} checked={asked ?? on} disabled={busy} onChange={(e) => void change(e.target.checked)} /><span className={styles.slider} /></label>
    </div>
  );
}

function Profile({ me }: { me: Me }) {
  const { refresh } = useSession();
  const { data } = useApi<{ cities: string[] }>('/summary');
  const { busy, error, run } = useAction();
  const [saved, setSaved] = useState(0);
  const [group, setGroup] = useState<Group>(me.blood_group);
  const bad = error?.fields ?? {};
  const donor = me.role === 'donor', fixedName = me.role === 'hospital' && me.verified;
  return (
    <Form className={styles.form} error={error} submit={(v) => void run(async () => { await api('PATCH', '/me', { ...(fixedName ? {} : { name: v.name }), ...(me.role === 'admin' ? {} : { phone: v.phone, city: v.city }), ...(donor && !me.verified ? { blood_group: group } : {}) }); await refresh(); setSaved(Date.now()); })}>
      <div className={styles.formGrid}>
        <Field label={me.role === 'hospital' ? 'Hospital Name' : 'Full Name'} error={bad.name} hint={fixedName ? 'Confirmed by staff. Ask an administrator to change it.' : undefined}>{(p) => <input {...p} name="name" defaultValue={me.name} disabled={fixedName} />}</Field>
        <Field label="Email Address" hint="Your sign-in. It cannot be changed here.">{(p) => <input {...p} value={me.email} disabled readOnly />}</Field>
        {me.role !== 'admin' && <>
          <Field label="Mobile Number" error={bad.phone}>{(p) => <input {...p} name="phone" type="tel" defaultValue={me.phone ?? ''} />}</Field>
          <Field label="City" error={bad.city}>{(p) => <select {...p} name="city" key={data ? 1 : 0} defaultValue={me.city}>{(data?.cities ?? [me.city]).map((c) => <option key={c}>{c}</option>)}</select>}</Field>
        </>}
      </div>
      {donor && (
        <div className={styles.inputGroup} role="group" aria-labelledby="bg">
          <span id="bg" className={styles.label}>Blood Group</span>
          <div className={styles.bloodGrid}>{GROUPS.map((g) => <button key={g} type="button" aria-label={spoken(g)} aria-pressed={group === g} disabled={me.verified} onClick={() => setGroup(g)} className={`${styles.bloodPill} ${group === g ? styles.bloodPillActive : ''}`}>{nice(g)}</button>)}</div>
          <p className={styles.toggleDesc}>{me.verified ? 'Recorded by staff when you gave blood, so it can no longer be changed here.' : 'You can correct this until your first donation is recorded.'}</p>
        </div>
      )}
      <div className={styles.saveRow}>{error && <span role="alert" className={styles.problem}>{error.message}</span>}<Saved at={saved} /><Button type="submit" loading={busy}>Save Changes</Button></div>
    </Form>
  );
}

function Preferences({ me }: { me: Me }) {
  const { refresh } = useSession();
  const { data } = useApi<Centres>('/public/centres');
  const { busy, error, run } = useAction();
  const [saved, setSaved] = useState(0);
  return (
    <Form className={styles.form} error={error} submit={(v) => void run(async () => { await api('PATCH', '/me', { centre_id: v.centre ? Number(v.centre) : null, max_km: Number(v.reach) || null }); await refresh(); setSaved(Date.now()); })}>
      <div className={styles.formGrid}>
        <Field label="Preferred Donation Centre" hint="Chosen for you when you book.">{(p) => <select {...p} name="centre" key={data ? 1 : 0} defaultValue={me.centre_id ?? ''}><option value="">The one in my city, if there is one</option>{data?.centres.map((c) => <option key={c.id} value={c.id}>{c.name}, {c.city}</option>)}</select>}</Field>
        <Field label="How Far You Can Travel" hint="Requests from further away are not shown to you, and those hospitals do not count you." error={error?.fields.max_km}>{(p) => <select {...p} name="reach" defaultValue={me.max_km ?? 0}>{REACH.map(([km, text]) => <option key={km} value={km}>{text}</option>)}</select>}</Field>
      </div>
      <div className={styles.saveRow}>{error && <span role="alert" className={styles.problem}>{error.message}</span>}<Saved at={saved} /><Button type="submit" loading={busy}>Save Preferences</Button></div>
    </Form>
  );
}

function Password({ me }: { me: Me }) {
  const { busy, error, run } = useAction();
  const [done, setDone] = useState(0);
  if (me.demo) return <p className={styles.toggleDesc}>This is a shared demo account, so it has no password to change.</p>;
  const bad = error?.fields ?? {};
  return (
    <Form key={done} className={styles.form} error={error} submit={(v) => void run(async () => { token.set((await api<{ token: string }>('POST', '/me/password', v)).token); setDone(Date.now()); })}>
      <Field label="Current Password" error={bad.current_password}>{(p) => <input {...p} name="current_password" type="password" autoComplete="current-password" />}</Field>
      <Field label="New Password" hint="At least 10 characters. Other devices are signed out." error={bad.new_password}>{(p) => <input {...p} name="new_password" type="password" autoComplete="new-password" />}</Field>
      {error && !Object.keys(bad).length && <p role="alert" className={styles.problem}>{error.message}</p>}
      <div className={styles.saveRow}><Saved at={done} /><Button type="submit" variant="outline" loading={busy}>Update Password</Button></div>
    </Form>
  );
}

export default function SettingsPage() {
  const router = useRouter();
  const { me: user, refresh } = useSession();
  const me = user!;
  const { busy, error, run } = useAction();
  const donor = me.role === 'donor';
  const download = () => void run(async () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(await api('GET', '/me/export'), null, 2)], { type: 'application/json' })); a.download = 'bloodbridge-my-data.json'; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });
  return (
    <div className={styles.container}>
      <h1 className={styles.title}>Account Settings</h1>
      <section className={styles.section} aria-labelledby="s1"><div className={styles.sectionHeader}><h2 id="s1" className={styles.sectionTitle}>Profile</h2></div><Profile me={me} /></section>
      <section className={styles.section} aria-labelledby="s2"><div className={styles.sectionHeader}><h2 id="s2" className={styles.sectionTitle}>What You See and Share</h2></div>
        <div className={styles.form}>
          <Toggle label="Shortage banner" desc="Show the red banner at the top when a blood group is critical." on={me.show_banner} field="show_banner" />
          {donor && <Toggle label="Available to give" desc="Count me when a hospital looks for donors. Turn this off while you are ill or away." on={me.available} field="available" />}
          {donor && <Toggle label="Leaderboard" desc={me.public_label ? `You appear as ${me.public_label}. Your real name is never shown.` : 'Show my number of donations under a made-up name.'} on={!!me.public_label} field="leaderboard" />}
        </div>
      </section>
      {donor && <section className={styles.section} aria-labelledby="s3"><div className={styles.sectionHeader}><h2 id="s3" className={styles.sectionTitle}>Donation Preferences</h2></div><Preferences me={me} /></section>}
      <section className={styles.section} aria-labelledby="s4"><div className={styles.sectionHeader}><h2 id="s4" className={styles.sectionTitle}>Security and Your Data</h2></div>
        <div className={styles.formGrid}>
          <Password me={me} />
          <div className={styles.form}>
            <div className={styles.inputGroup}><h3 className={styles.label}>Download your data</h3><p className={styles.toggleDesc}>Everything kept about you, as a file: your account, {donor ? 'donations and offers' : me.role === 'hospital' ? 'and requests' : 'and settings'}.</p><div><Button variant="outline" loading={busy} onClick={download}>Download My Data</Button></div>{error && <p role="alert" className={styles.problem}>{error.message}</p>}</div>
            {me.role !== 'admin' && <div className={styles.inputGroup}><h3 className={styles.label}>Delete your account</h3>
              <p className={styles.toggleDesc}>{me.demo ? 'The shared demo account cannot be deleted.' : `Removes you and ${donor ? `${plural(me.donations, 'donation record')}` : 'your requests'} for good. Stock totals stay, without your name.`}</p>
              {!me.demo && <div><Confirm label="Delete Account" ask="Delete everything about you? This cannot be undone." yes="Yes, delete" variant="danger" act={async () => { await api('DELETE', '/me'); token.clear(); await refresh(); router.replace('/'); }} /></div>}</div>}
          </div>
        </div>
      </section>
    </div>
  );
}
