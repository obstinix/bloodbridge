'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { HeartHandshake, Hospital, ShieldCheck } from 'lucide-react';
import { api, type Me, type Role } from '@/lib/api';
import { useOverview, useSession } from '@/lib/session';
import { useAction } from '@/lib/useAction';
import Button from '@/components/Button/Button';
import Field, { Form } from '@/components/Field/Field';
import AuthShell from '../AuthShell';
import styles from '../auth.module.css';

const DEMO = [
  { role: 'donor', label: 'Donor', icon: HeartHandshake }, { role: 'hospital', label: 'Hospital', icon: Hospital }, { role: 'admin', label: 'Admin', icon: ShieldCheck },
] satisfies { role: Role; label: string; icon: unknown }[];

export default function LoginPage() {
  const { signIn } = useSession();
  const { data } = useOverview();
  const { busy, error, run } = useAction();
  const [using, setUsing] = useState<Role | 'form'>();
  const enter = (how: Role | 'form', path: string, body: unknown) => { setUsing(how); void run(async () => signIn(await api<{ token: string; user: Me }>('POST', path, body))); };

  return (
    <AuthShell title="Sign In" desc="Access the emergency blood network dashboard." tagline="Connecting hospitals that need blood with stock, and with donors who can help.">
      <Form className={styles.form} submit={(v) => enter('form', '/login', v)}>
        {error && <p className={styles.errorText} role="alert">{error.message}</p>}
        <Field label="Email Address">{(p) => <input {...p} name="email" type="email" autoComplete="username" placeholder="you@example.com" />}</Field>
        <Field label="Password">{(p) => <input {...p} name="password" type="password" autoComplete="current-password" />}</Field>
        <Button size="lg" type="submit" loading={busy && using === 'form'} disabled={busy} fullWidth>Sign In</Button>
      </Form>
      {data?.demo && (
        <section className={styles.demo} aria-labelledby="demo">
          <h2 id="demo" className={styles.demoTitle}><span>Or look around as</span></h2>
          <div className={styles.roleGrid}>
            {DEMO.map(({ role, label, icon: Icon }) => (
              <button key={role} type="button" className={`${styles.roleCard} ${busy && using === role ? styles.roleCardActive : ''}`} disabled={busy} onClick={() => enter(role, '/demo-login', { role })}>
                <Icon className={styles.roleIcon} size={22} aria-hidden="true" />
                <span className={styles.roleLabel}>{busy && using === role ? 'Opening' : label}</span>
              </button>
            ))}
          </div>
          <p className={styles.demoNote}>One click, no password. These accounts are shared, the people in them are invented, and they start afresh each day.</p>
        </section>
      )}
      <p className={styles.footerLink}>Don&apos;t have an account? <Link href="/register">Register now</Link></p>
    </AuthShell>
  );
}
