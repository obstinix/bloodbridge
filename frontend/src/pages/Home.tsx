import { useState } from 'react';
import { Link } from 'react-router';
import { useApi, type Group, type GroupInfo, type Summary } from '../api';
import { Failed, Loading, nice, plural, spoken, useSession } from '../ui';

const FULL = 50; // units at which a bag is drawn full

function Bag({ info, state, picked, pick }: { info: GroupInfo; state: string; picked: boolean; pick: () => void }) {
  const short = info.units < info.requested;
  return (
    <button className={`bag ${state}`} aria-pressed={picked} onClick={pick}>
      <span className="bag-name"><span aria-hidden="true">{nice(info.blood_group)}</span><span className="sr">{spoken(info.blood_group)}: </span></span>
      <span className="bag-body"><span className="bag-fill" style={{ height: `${Math.min(100, (info.units / FULL) * 100)}%` }} /></span>
      <span className="bag-units">{info.units}<span className="sr"> in stock, </span></span>
      <span className="bag-need">{info.requested ? `${info.requested} requested` : 'none requested'}{short && <b><span className="sr">, </span>Short by {info.requested - info.units}</b>}</span>
    </button>
  );
}

function list(groups: Group[]) {
  const names = groups.map(nice);
  return names.length === 8 ? 'everyone' : names.length < 2 ? names.join() : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
}

export function Home() {
  const { data, error, reload } = useApi<Summary>('/summary');
  const { me } = useSession();
  const [picked, setPicked] = useState<Group | null>(null);
  const [mode, setMode] = useState<'can_give_to' | 'can_receive_from'>('can_give_to');
  const info = data?.groups.find((g) => g.blood_group === picked);
  return (
    <main id="main" tabIndex={-1} className="home">
      <div className="intro">
        <h1>Every second <i>counts.</i></h1>
        <p>Hospitals ask for blood here. BloodBridge checks the stock, and tells donors nearby when their group can help.</p>
        {!me && <p className="buttons"><Link className="button primary" to="/register">Become a donor</Link><Link className="button" to="/register?as=hospital">Register a hospital</Link></p>}
      </div>
      <section aria-labelledby="stock">
        <div className="section-head"><h2 id="stock">Red cells in stock</h2>{data && <p>{plural(data.open_requests, 'open request')}{data.demo && '. All people and figures are invented for this demo'}.</p>}</div>
        {!data && (error ? <Failed error={error} retry={reload} /> : <Loading what="the stock" />)}
        {data && <>
          <div className="bags">{data.groups.map((g) => <Bag key={g.blood_group} info={g} picked={g.blood_group === picked}
            state={!info ? '' : g === info ? 'picked' : info[mode].includes(g.blood_group) ? 'match' : 'dim'} pick={() => setPicked(g.blood_group === picked ? null : g.blood_group)} />)}</div>
          <div className="compat">
            <div className="switch" role="group" aria-label="Show compatibility">
              <button aria-pressed={mode === 'can_give_to'} onClick={() => setMode('can_give_to')}>Can give to</button>
              <button aria-pressed={mode === 'can_receive_from'} onClick={() => setMode('can_receive_from')}>Can receive from</button>
            </div>
            <p aria-live="polite">{info ? <>{nice(info.blood_group)} {mode === 'can_give_to' ? 'red cells can go to' : 'patients can receive red cells from'} <b>{list(info[mode])}</b>.</> : 'Choose a blood group to see who it matches.'}</p>
          </div>
        </>}
      </section>
      {data && <section className="who" aria-labelledby="who">
        <h2 id="who">Who can give</h2>
        <ul><li>People aged {data.rules.min_age} to {data.rules.max_age}, in good health on the day.</li>
          <li>Men every {data.rules.interval_days.male} days, women every {data.rules.interval_days.female} days.</li>
          <li>Staff at the blood bank make the final check, including weight and haemoglobin.</li></ul>
        <p className="muted">Ages and intervals follow the National Blood Transfusion Council's donor selection guidelines (India, 2017).</p>
      </section>}
    </main>
  );
}
