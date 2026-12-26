import { useState } from 'react';
import { api, useApi, type Match, type Me, type StaffRequest, type Summary } from '../api';
import { ActionButton, day, Failed, Field, Form, isoDay, Loading, nice, plural, Tag, Urgent } from '../ui';
import { Account } from './Account';

function Matches({ id }: { id: number }) {
  const { data, error, reload } = useApi<Match[]>(`/requests/${id}/matches`);
  if (!data) return error ? <Failed error={error} retry={reload} /> : <Loading what="donors" />;
  const total = data.reduce((n, m) => n + m.donors, 0);
  if (!total) return <p>No registered donor with a suitable group can give right now.</p>;
  return <><p>{plural(total, 'donor')} with a suitable group can give now. Their details stay private until they offer.</p>
    <ul className="matches">{data.slice(0, 6).map((m) => <li key={m.city}><b>{m.donors}</b> {m.city}<span className="muted">{m.distance_km ? `${m.distance_km} km` : 'your city'}</span></li>)}</ul></>;
}

export function Offers({ offers }: { offers: StaffRequest['offers'] }) {
  return offers.length ? <><h3>Offers to help</h3><ul className="rows">{offers.map((o, i) => <li key={i}><span><Tag group={o.blood_group} /> {o.name}, {o.city}</span><a href={`tel:${o.phone}`}>{o.phone}</a></li>)}</ul></> : <p className="muted">No donor has offered yet.</p>;
}

function Card({ r, reload }: { r: StaffRequest; reload: () => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const inStock = r.stock.reduce((n, s) => n + s.units, 0);
  return (
    <li className="card">
      <p className="row-title"><Tag group={r.blood_group} /> {plural(r.units, 'unit')} by {day(r.needed_by)}</p>
      <p className="muted"><Urgent level={r.urgency} /> {inStock >= r.units ? 'Suitable blood is in stock. An administrator will issue it.' : `Only ${plural(inStock, 'suitable unit')} in stock.`}</p>
      <Offers offers={r.offers} />
      {open && <Matches id={r.id} />}
      <p className="buttons"><button className="button quiet" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Hide donors' : 'Find donors'}</button>
        <ActionButton kind="quiet" confirm="Cancel this request?" act={async () => { await api('POST', `/requests/${r.id}/cancel`); await reload(); }}>Cancel request</ActionButton></p>
    </li>
  );
}

export function Hospital({ me }: { me: Me }) {
  const { data, error, reload } = useApi<StaffRequest[]>('/requests');
  const summary = useApi<Summary>('/summary').data;
  const open = data?.filter((r) => r.status === 'open') ?? [], closed = data?.filter((r) => r.status !== 'open') ?? [];
  return (
    <main id="main" tabIndex={-1}>
      <h1>{me.name}</h1>
      {!me.verified && <p className="notice">An administrator is checking your hospital. You can ask for blood once that is done.</p>}
      <div className="columns">
        <section aria-labelledby="open"><h2 id="open">Open requests</h2>
          {!data && (error ? <Failed error={error} retry={reload} /> : <Loading what="your requests" />)}
          {data && !open.length && <p className="empty">You have no open requests.</p>}
          <ul className="cards">{open.map((r) => <Card key={r.id} r={r} reload={reload} />)}</ul>
          {closed.length > 0 && <details><summary>{plural(closed.length, 'closed request')}</summary><ul className="rows">{closed.map((r) => <li key={r.id}><span><Tag group={r.blood_group} /> {plural(r.units, 'unit')}, needed by {day(r.needed_by)}</span><span className="muted">{r.status === 'fulfilled' ? 'Issued' : 'Cancelled'}</span></li>)}</ul></details>}
        </section>
        <div>
          {me.verified && summary && <section aria-labelledby="ask"><h2 id="ask">Ask for blood</h2>
            <Form key={data?.length} button="Send request" submit={async (v) => { await api('POST', '/requests', { ...v, units: Number(v.units) }); await reload(); }}>{(bad) => <>
              <div className="pair"><Field label="Patient's group" error={bad.blood_group}>{(p) => <select {...p} name="blood_group" defaultValue=""><option value="" disabled>Choose</option>{summary.groups.map((g) => <option key={g.blood_group} value={g.blood_group}>{nice(g.blood_group)}</option>)}</select>}</Field>
                <Field label="Units" error={bad.units}>{(p) => <input {...p} name="units" type="number" min={1} max={20} defaultValue={1} />}</Field></div>
              <div className="pair"><Field label="How urgent" error={bad.urgency}>{(p) => <select {...p} name="urgency" defaultValue="routine"><option value="routine">Routine</option><option value="urgent">Urgent</option><option value="critical">Critical</option></select>}</Field>
                <Field label="Needed by" error={bad.needed_by}>{(p) => <input {...p} name="needed_by" type="date" min={isoDay()} max={isoDay(30)} defaultValue={isoDay(2)} />}</Field></div></>}</Form></section>}
          <Account me={me} />
        </div>
      </div>
    </main>
  );
}
