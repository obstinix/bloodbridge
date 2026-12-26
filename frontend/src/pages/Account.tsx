import { api, token, useApi, type Me, type Summary } from '../api';
import { ActionButton, Field, Form, useAction, useSession } from '../ui';
import { useState } from 'react';

export function Account({ me }: { me: Me }) {
  const { refresh, signOut } = useSession();
  const { data } = useApi<Summary>('/summary');
  const [saved, setSaved] = useState(false);
  const toggle = useAction();
  return (
    <section aria-labelledby="account"><h2 id="account">Your account</h2>
      {me.role === 'donor' && <p className="field check"><input id="available" type="checkbox" checked={me.available} disabled={toggle.busy} onChange={(e) => { const available = e.target.checked; void toggle.run(async () => { await api('PATCH', '/me', { available }); await refresh(); }); }} />
        <label htmlFor="available">Count me when hospitals look for donors</label>{toggle.error && <span className="error" role="alert">{toggle.error.message}</span>}</p>}
      <details><summary>Change phone or city</summary>
        {data && <Form button="Save" submit={async (v) => { setSaved(false); await api('PATCH', '/me', v); await refresh(); setSaved(true); }}>{(bad) => <>
          <Field label="Mobile number" error={bad.phone}>{(p) => <input {...p} name="phone" type="tel" defaultValue={me.phone ?? ''} />}</Field>
          <Field label="City" error={bad.city}>{(p) => <select {...p} name="city" defaultValue={me.city}>{data.cities.map((c) => <option key={c}>{c}</option>)}</select>}</Field></>}</Form>}
        {saved && <p className="good" role="status">Saved.</p>}</details>
      {!me.demo && <ActionButton kind="quiet" confirm="Delete your account and everything in it? This cannot be undone." act={async () => { await api('DELETE', '/me'); token.clear(); await signOut(); }}>Delete account</ActionButton>}
    </section>
  );
}
