import { useState } from 'react';
import { api, useApi, type Overview, type StaffRequest } from '../api';
import { ActionButton, day, Failed, Field, Form, isoDay, Loading, nice, plural, spoken, Tag, Urgent } from '../ui';
import { Offers } from './Hospital';

/** Take the patient's own group first, then the least scarce suitable one: the order the server sends. */
function suggest(r: StaffRequest) {
  let left = r.units;
  return Object.fromEntries(r.stock.map((s) => { const n = Math.min(left, s.units); left -= n; return [s.blood_group, n]; }));
}

function Issue({ r, done }: { r: StaffRequest; done: () => Promise<void> }) {
  const [use, setUse] = useState<Record<string, number>>(() => suggest(r));
  const chosen = Object.values(use).reduce((a, b) => a + b, 0);
  const inStock = r.stock.reduce((n, s) => n + s.units, 0);
  return (
    <li className="card">
      <p className="row-title"><Tag group={r.blood_group} /> {plural(r.units, 'unit')} for {r.hospital}, {r.city}</p>
      <p className="muted"><Urgent level={r.urgency} /> Needed by {day(r.needed_by)}</p>
      <Offers offers={r.offers} />
      {inStock < r.units ? <p className="notice bad">Only {plural(inStock, 'suitable unit')} in stock. This needs {r.units - inStock} more.</p> : <>
        <div className="allot">{r.stock.map((s) => <label key={s.blood_group}><span aria-hidden="true">{nice(s.blood_group)}</span><span className="sr">{spoken(s.blood_group)} units to issue</span>
          <input type="number" min={0} max={s.units} value={use[s.blood_group] ?? 0} onChange={(e) => setUse({ ...use, [s.blood_group]: Math.max(0, Math.min(s.units, Math.trunc(Number(e.target.value)) || 0)) })} /><small>of {s.units}</small></label>)}</div>
        {chosen === r.units ? <ActionButton kind="primary" act={async () => { await api('POST', `/requests/${r.id}/fulfil`, { use }); await done(); }}>Issue {plural(r.units, 'unit')}</ActionButton>
          : <p className="error">{plural(chosen, 'unit')} chosen, {r.units} needed.</p>}</>}
    </li>
  );
}

export function Admin() {
  const requests = useApi<StaffRequest[]>('/requests'), overview = useApi<Overview>('/admin');
  const reload = async () => { await Promise.all([requests.reload(), overview.reload()]); };
  const o = overview.data, open = requests.data?.filter((r) => r.status === 'open') ?? [], waiting = o?.hospitals.filter((h) => !h.verified) ?? [];
  const error = requests.error ?? overview.error;
  return (
    <main id="main" tabIndex={-1}>
      <h1>Blood bank</h1>
      {(!o || !requests.data) ? (error ? <Failed error={error} retry={reload} /> : <Loading what="the blood bank" />) : <>
        <p>{plural(o.donors, 'donor')} and {plural(o.hospitals.length, 'hospital')} registered.</p>
        {waiting.length > 0 && <section aria-labelledby="new"><h2 id="new">Hospitals to confirm</h2><ul className="rows">{waiting.map((h) => <li key={h.id}><div><p className="row-title">{h.name}, {h.city}</p><p className="muted">{h.email}, {h.phone}</p></div>
          <ActionButton confirm={`Let ${h.name} ask for blood?`} act={async () => { await api('POST', `/hospitals/${h.id}/verify`); await reload(); }}>Confirm</ActionButton></li>)}</ul></section>}
        <div className="columns">
          <section aria-labelledby="req"><h2 id="req">Open requests</h2>{!open.length && <p className="empty">Every request has been dealt with.</p>}
            <ul className="cards">{open.map((r) => <Issue key={`${r.id}-${r.stock.map((s) => s.units)}`} r={r} done={reload} />)}</ul></section>
          <div>
            <section aria-labelledby="today"><h2 id="today">Booked donations</h2>{!o.donations.length && <p className="empty">Nothing is booked.</p>}
              <ul className="rows">{o.donations.map((d) => <li key={d.id}><div><p className="row-title"><Tag group={d.blood_group} /> {d.name}</p><p className="muted">{day(d.date)}, {d.phone}</p></div>
                {d.date <= isoDay() && <span className="buttons"><ActionButton act={async () => { await api('POST', `/donations/${d.id}/complete`); await reload(); }}>Received</ActionButton>
                  <ActionButton kind="quiet" confirm="Record that nobody came?" act={async () => { await api('POST', `/donations/${d.id}/cancel`); await reload(); }}>No show</ActionButton></span>}</li>)}</ul></section>
            <section aria-labelledby="levels"><h2 id="levels">Stock</h2>
              <table><thead><tr><th scope="col">Group</th><th scope="col">Units</th><th scope="col">Issued per week</th></tr></thead>
                <tbody>{o.stock.map((s) => <tr key={s.blood_group}><th scope="row"><Tag group={s.blood_group} /></th><td>{s.units}</td><td>{s.issued_per_week}</td></tr>)}</tbody></table>
              <p className="hint">Weekly use is the average of the last 8 weeks.</p>
              <details><summary>Correct the stock</summary><Form key={o.changes[0]?.at} button="Save change" submit={async (v) => { await api('POST', '/stock', { ...v, change: Number(v.change) }); await reload(); }}>{(bad) => <>
                <div className="pair"><Field label="Group" error={bad.blood_group}>{(p) => <select {...p} name="blood_group">{o.stock.map((s) => <option key={s.blood_group} value={s.blood_group}>{nice(s.blood_group)}</option>)}</select>}</Field>
                  <Field label="Change" hint="Use a minus sign to remove." error={bad.change}>{(p) => <input {...p} name="change" type="number" defaultValue="" />}</Field></div>
                <Field label="Reason" error={bad.reason}>{(p) => <input {...p} name="reason" placeholder="Expired units" />}</Field></>}</Form></details></section>
            <section aria-labelledby="log"><h2 id="log">Latest movements</h2><ul className="rows">{o.changes.slice(0, 10).map((c, i) => <li key={i}><span><b className="change">{c.change > 0 ? '+' : '\u2212'}{Math.abs(c.change)}</b> <Tag group={c.blood_group} /> {c.reason}</span><span className="muted">{day(c.at)}</span></li>)}</ul></section>
          </div>
        </div></>}
    </main>
  );
}
