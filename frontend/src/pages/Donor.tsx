import { api, useApi, type Donation, type Me, type Opportunity } from '../api';
import { ActionButton, day, Failed, Field, Form, isoDay, Loading, nice, plural, Tag, Urgent, useSession } from '../ui';
import { Account } from './Account';

export function Donor({ me }: { me: Me }) {
  const { refresh } = useSession();
  const donations = useApi<Donation[]>('/donations');
  const needs = useApi<Opportunity[]>('/opportunities');
  const booked = donations.data?.find((d) => d.status === 'scheduled');
  const past = donations.data?.filter((d) => d.status !== 'scheduled') ?? [];
  const both = async () => { await Promise.all([donations.reload(), refresh()]); };
  const first = me.eligible_from ?? isoDay();
  return (
    <main id="main" tabIndex={-1}>
      <div className="person"><p className="big-group" aria-hidden="true">{nice(me.blood_group)}</p><div><h1>{me.name}</h1>
        <p>{me.donations ? `You have given blood ${me.donations === 1 ? 'once' : `${me.donations} times`}` : 'You have not given blood through BloodBridge yet'}{me.last_donation && `, last on ${day(me.last_donation)}`}. {me.eligible_from ? <b>You can give again from {day(me.eligible_from)}.</b> : <b>You can give now.</b>}</p></div></div>
      <div className="columns">
        <section aria-labelledby="needs"><h2 id="needs">Requests you can help with</h2>
          {!needs.data && (needs.error ? <Failed error={needs.error} retry={needs.reload} /> : <Loading what="requests" />)}
          {needs.data?.length === 0 && <p className="empty">No open request matches {nice(me.blood_group)} right now. This list updates by itself.</p>}
          <ul className="rows">{needs.data?.map((r) => <li key={r.id}>
            <div><p className="row-title"><Tag group={r.blood_group} /> {plural(r.units, 'unit')} for {r.hospital}</p>
              <p className="muted"><Urgent level={r.urgency} /> Needed by {day(r.needed_by)}. {r.distance_km ? `${r.city}, about ${r.distance_km} km from you` : `In ${r.city}, your city`}.</p>
              {r.offered && <p className="good">The hospital can now see your name and number.</p>}</div>
            {r.offered ? <ActionButton kind="quiet" act={async () => { await api('DELETE', `/requests/${r.id}/offer`); await needs.reload(); }}>Withdraw</ActionButton>
              : !me.eligible_from && me.available && <ActionButton kind="primary" confirm="Share your name and number with this hospital?" act={async () => { await api('POST', `/requests/${r.id}/offer`); await needs.reload(); }}>Offer to help</ActionButton>}
          </li>)}</ul></section>
        <div>
          <section aria-labelledby="book"><h2 id="book">Your next donation</h2>
            {!donations.data && (donations.error ? <Failed error={donations.error} retry={donations.reload} /> : <Loading what="your donations" />)}
            {booked && <div className="card"><p className="row-title">Booked for {day(booked.date)}</p><p className="muted">Bring a photo ID, and eat and drink before you come.</p>
              <ActionButton kind="quiet" confirm="Cancel this booking?" act={async () => { await api('POST', `/donations/${booked.id}/cancel`); await both(); }}>Cancel booking</ActionButton></div>}
            {donations.data && !booked && <Form button="Book" submit={async (v) => { await api('POST', '/donations', v); await both(); }}>{(bad) =>
              <Field label="Date" error={bad.date} hint={`From ${day(first)}`}>{(p) => <input {...p} name="date" type="date" min={first} defaultValue={first} />}</Field>}</Form>}</section>
          {past.length > 0 && <section aria-labelledby="past"><h2 id="past">History</h2><ul className="rows">{past.map((d) => <li key={d.id}><span>{day(d.date)}</span><span className="muted">{d.status === 'completed' ? 'Given' : 'Cancelled'}</span></li>)}</ul></section>}
          <Account me={me} />
        </div>
      </div>
    </main>
  );
}
