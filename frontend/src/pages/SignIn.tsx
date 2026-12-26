import { useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router';
import { api, useApi, type Me, type Summary } from '../api';
import { ActionButton, Failed, Field, Form, isoDay, Loading, nice, useSession } from '../ui';

type Entry = { token: string; user: Me };

export function SignIn() {
  const { me, signIn } = useSession();
  const { data } = useApi<Summary>('/summary');
  const go = useNavigate();
  if (me) return <Navigate to="/dashboard" replace />;
  const enter = (e: Entry) => { signIn(e.token, e.user); void go('/dashboard'); };
  return (
    <main id="main" tabIndex={-1} className="narrow">
      <h1>Sign in</h1>
      <Form button="Sign in" submit={async (v) => enter(await api<Entry>('POST', '/login', v))}>{() => <>
        <Field label="Email">{(p) => <input {...p} name="email" type="email" autoComplete="username" />}</Field>
        <Field label="Password">{(p) => <input {...p} name="password" type="password" autoComplete="current-password" />}</Field></>}
      </Form>
      <p>New here? <Link to="/register">Create an account</Link>.</p>
      {data?.demo && <section className="notice"><h2>Look around with a demo account</h2><p>These are shared, and the people in them are invented.</p>
        <p className="buttons">{(['donor', 'hospital', 'admin'] as const).map((role) => <ActionButton key={role} act={async () => enter(await api<Entry>('POST', '/demo-login', { role }))}>{role === 'admin' ? 'Administrator' : role === 'donor' ? 'Donor' : 'Hospital'}</ActionButton>)}</p></section>}
    </main>
  );
}

export function Register() {
  const { me, signIn } = useSession();
  const { data, error, reload } = useApi<Summary>('/summary');
  const [params] = useSearchParams();
  const [role, setRole] = useState(params.get('as') === 'hospital' ? 'hospital' : 'donor');
  const go = useNavigate();
  if (me) return <Navigate to="/dashboard" replace />;
  if (!data) return <main id="main" tabIndex={-1} className="narrow"><h1>Create an account</h1>{error ? <Failed error={error} retry={reload} /> : <Loading what="the form" />}</main>;
  return (
    <main id="main" tabIndex={-1} className="narrow">
      <h1>Create an account</h1>
      {data.demo && <p className="notice">This is a demo. Please use made-up details.</p>}
      <div className="switch" role="group" aria-label="Account type">
        <button aria-pressed={role === 'donor'} onClick={() => setRole('donor')}>I want to donate</button>
        <button aria-pressed={role === 'hospital'} onClick={() => setRole('hospital')}>I represent a hospital</button>
      </div>
      <Form key={role} button="Create account" submit={async (v) => { const e = await api<Entry>('POST', '/register', { ...v, role, consent: v.consent === 'on' }); signIn(e.token, e.user); void go('/dashboard'); }}>{(bad) => <>
        <Field label={role === 'donor' ? 'Full name' : 'Hospital name'} error={bad.name}>{(p) => <input {...p} name="name" autoComplete={role === 'donor' ? 'name' : 'organization'} />}</Field>
        <Field label="Email" error={bad.email}>{(p) => <input {...p} name="email" type="email" autoComplete="email" />}</Field>
        <Field label="Password" hint="At least 10 characters." error={bad.password}>{(p) => <input {...p} name="password" type="password" autoComplete="new-password" />}</Field>
        <div className="pair">
          <Field label="Mobile number" error={bad.phone}>{(p) => <input {...p} name="phone" type="tel" autoComplete="tel" />}</Field>
          <Field label="City" error={bad.city}>{(p) => <select {...p} name="city" defaultValue=""><option value="" disabled>Choose</option>{data.cities.map((c) => <option key={c}>{c}</option>)}</select>}</Field>
        </div>
        {role === 'donor' && <>
          <div className="pair">
            <Field label="Blood group" error={bad.blood_group}>{(p) => <select {...p} name="blood_group" defaultValue=""><option value="" disabled>Choose</option>{data.groups.map((g) => <option key={g.blood_group} value={g.blood_group}>{nice(g.blood_group)}</option>)}</select>}</Field>
            <Field label="Sex" hint="Sets the time between donations." error={bad.sex}>{(p) => <select {...p} name="sex" defaultValue=""><option value="" disabled>Choose</option><option value="female">Female</option><option value="male">Male</option></select>}</Field>
          </div>
          <Field label="Date of birth" error={bad.birth_date}>{(p) => <input {...p} name="birth_date" type="date" max={isoDay()} autoComplete="bday" />}</Field>
          <div className="field check"><input id="consent" name="consent" type="checkbox" aria-invalid={bad.consent ? true : undefined} aria-describedby="consent-d" /><label htmlFor="consent">BloodBridge may keep these details to match me with requests.</label>
            <p id="consent-d" className={bad.consent ? 'error' : 'hint'}>{bad.consent ?? 'Hospitals see your name and number only for requests you offer to help with. You can delete your account at any time.'}</p></div>
        </>}
        {role === 'hospital' && <p className="hint">An administrator confirms each hospital before it can ask for blood.</p>}</>}
      </Form>
    </main>
  );
}
