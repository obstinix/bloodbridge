'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { HeartHandshake, Hospital } from 'lucide-react';
import { api, useApi, type Group, type Me } from '@/lib/api';
import { GROUPS, isoDay, nice, spoken } from '@/lib/format';
import { useOverview, useSession } from '@/lib/session';
import { useAction } from '@/lib/useAction';
import Button from '@/components/Button/Button';
import Field, { Form } from '@/components/Field/Field';
import ServerNotice from '@/components/Notice/Notice';
import AuthShell from '../AuthShell';
import styles from '../auth.module.css';

export default function RegisterPage() {
  const { signIn } = useSession();
  const { data: overview } = useOverview();
  const { data, error: down, reload } = useApi<{ cities: string[]; rules: { min_age: number; max_age: number; first_time_max_age: number } }>('/summary');
  const { busy, error, run } = useAction();
  const [role, setRole] = useState<'donor' | 'hospital'>('donor');
  const [group, setGroup] = useState<Group>();
  const bad = error?.fields ?? {};
  const submit = (v: Record<string, string>) => void run(async () => signIn(await api<{ token: string; user: Me }>('POST', '/register', { ...v, role, blood_group: group, consent: v.consent === 'on' })));

  return (
    <AuthShell title="Register" desc="Create your account to join the network." tagline="Every second counts in an emergency. Join as a donor, or register your hospital.">
      {!data && <ServerNotice error={down} waiting retry={() => void reload()} />}
      <Form className={styles.form} submit={submit} error={error}>
        {error && <p className={styles.errorText} role="alert">{error.message}</p>}
        {overview?.demo && <p className={styles.demoNote}>This is a demonstration, so please use made-up details.</p>}
        <div className={styles.inputGroup} role="group" aria-labelledby="join">
          <span id="join" className={styles.label}>Join As</span>
          <div className={styles.roleGrid} style={{ gridTemplateColumns: '1fr 1fr' }}>
            {([['donor', 'Donor', HeartHandshake], ['hospital', 'Hospital', Hospital]] as const).map(([value, label, Icon]) => (
              <button key={value} type="button" aria-pressed={role === value} onClick={() => setRole(value)} className={`${styles.roleCard} ${role === value ? styles.roleCardActive : ''}`}>
                <Icon className={styles.roleIcon} size={22} aria-hidden="true" /><span className={styles.roleLabel}>{label}</span>
              </button>
            ))}
          </div>
        </div>
        <Field label={role === 'donor' ? 'Full Name' : 'Hospital Name'} error={bad.name}>{(p) => <input {...p} name="name" autoComplete={role === 'donor' ? 'name' : 'organization'} />}</Field>
        <Field label="Email Address" error={bad.email}>{(p) => <input {...p} name="email" type="email" autoComplete="email" placeholder="name@example.com" />}</Field>
        <Field label="Password" hint="At least 10 characters." error={bad.password}>{(p) => <input {...p} name="password" type="password" autoComplete="new-password" />}</Field>
        <div className={styles.pair}>
          <Field label="Mobile Number" error={bad.phone}>{(p) => <input {...p} name="phone" type="tel" autoComplete="tel" />}</Field>
          <Field label="City" error={bad.city}>{(p) => <select {...p} name="city" defaultValue=""><option value="" disabled>Choose</option>{data?.cities.map((c) => <option key={c}>{c}</option>)}</select>}</Field>
        </div>
        {role === 'donor' ? <>
          <div className={styles.inputGroup} role="group" aria-labelledby="group" aria-describedby={bad.blood_group ? 'group-note' : undefined}>
            <span id="group" className={styles.label}>Blood Group</span>
            <div className={styles.bloodGrid}>
              {GROUPS.map((g, i) => (
                <button key={g} type="button" aria-label={spoken(g)} aria-pressed={group === g} aria-invalid={(bad.blood_group && i === 0) || undefined} onClick={() => setGroup(g)} className={`${styles.bloodPill} ${group === g ? styles.bloodPillActive : ''}`}>{nice(g)}</button>
              ))}
            </div>
            {bad.blood_group && <p id="group-note" className={styles.errorText}>{bad.blood_group}</p>}
          </div>
          <div className={styles.pair}>
            <Field label="Date of Birth" error={bad.birth_date} hint={data && `${data.rules.min_age} to ${data.rules.max_age}, or up to ${data.rules.first_time_max_age} for a first donation.`}>{(p) => <input {...p} name="birth_date" type="date" max={isoDay()} autoComplete="bday" />}</Field>
            <Field label="Sex" error={bad.sex} hint="Sets the time between donations.">{(p) => <select {...p} name="sex" defaultValue=""><option value="" disabled>Choose</option><option value="female">Female</option><option value="male">Male</option></select>}</Field>
          </div>
          <div>
            <label className={styles.consent}><input name="consent" type="checkbox" aria-invalid={bad.consent ? true : undefined} aria-describedby="consent-note" /><span>BloodBridge may keep these details to match me with requests.</span></label>
            <p id="consent-note" className={bad.consent ? styles.errorText : styles.demoNote}>{bad.consent ?? 'Hospitals see your name and number only for requests you offer to help with. You can delete your account at any time.'}</p>
          </div>
        </> : <p className={styles.demoNote}>An administrator confirms each hospital before it can ask for blood.</p>}
        <Button size="lg" type="submit" loading={busy} fullWidth>Register</Button>
      </Form>
      <p className={styles.footerLink}>Already have an account? <Link href="/login">Sign In</Link></p>
    </AuthShell>
  );
}
