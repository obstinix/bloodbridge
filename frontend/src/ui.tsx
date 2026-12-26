import { createContext, useContext, useEffect, useId, useState, type FormEvent, type ReactNode } from 'react';
import { ApiError, type Group, type Me, type Urgency } from './api';

export const Session = createContext<{ me: Me | null | undefined; refresh: () => Promise<void>; signIn: (token: string, me: Me) => void; signOut: () => Promise<void> }>(null!);
export const useSession = () => useContext(Session);

export const day = (iso: string) => new Date(iso + (iso.length === 10 ? 'T00:00' : '')).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
export const isoDay = (offset = 0) => { const d = new Date(); d.setDate(d.getDate() + offset); return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 10); };
export const plural = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`;
export const nice = (g: Group) => g.replace('-', '\u2212');
/** "O−" is read aloud as "O minus" or skipped, so screen readers get the full name. */
export const spoken = (g: Group) => g.replace('-', ' negative').replace('+', ' positive');

export const Tag = ({ group }: { group: Group }) => <span className="tag"><span aria-hidden="true">{nice(group)}</span><span className="sr">{spoken(group)}</span></span>;
export const Urgent = ({ level }: { level: Urgency }) => <span className={`urgency ${level}`}>{level === 'critical' ? 'Critical' : level === 'urgent' ? 'Urgent' : 'Routine'}</span>;

export function Loading({ what }: { what: string }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => { const t = setTimeout(() => setSlow(true), 2500); return () => clearTimeout(t); }, []);
  return <p className="muted" role="status">{slow ? 'The server was asleep and is starting. This can take a few seconds.' : `Loading ${what}`}</p>;
}

export const Failed = ({ error, retry }: { error: ApiError; retry: () => void }) => (
  <div className="notice bad" role="alert"><p>{error.message}</p><button className="button quiet" onClick={retry}>Try again</button></div>
);

/** Runs an action once at a time and shows what went wrong. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError>();
  const run = async (work: () => Promise<void>) => {
    if (busy) return;
    setBusy(true); setError(undefined);
    try { await work(); } catch (e) { setError(e instanceof ApiError ? e : new ApiError(0, 'Something went wrong. Please try again.')); }
    setBusy(false);
  };
  return { busy, error, run };
}

export function ActionButton({ children, act, kind = '', confirm }: { children: ReactNode; act: () => Promise<void>; kind?: string; confirm?: string }) {
  const { busy, error, run } = useAction();
  const [asking, setAsking] = useState(false);
  if (asking) return (
    <span className="confirm"><span>{confirm}</span>
      <button className="button danger" disabled={busy} autoFocus onClick={() => run(async () => { await act(); setAsking(false); })}>{children}</button>
      <button className="button quiet" onClick={() => setAsking(false)}>Keep</button>{error && <span className="error" role="alert">{error.message}</span>}</span>
  );
  return <span className="action"><button className={`button ${kind}`} disabled={busy} onClick={() => confirm ? setAsking(true) : run(act)}>{children}</button>{error && <span className="error" role="alert">{error.message}</span>}</span>;
}

export function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string; children: (props: { id: string; 'aria-describedby'?: string; 'aria-invalid'?: true }) => ReactNode }) {
  const id = useId();
  return <div className="field"><label htmlFor={id}>{label}</label>{children({ id, 'aria-describedby': hint || error ? id + 'd' : undefined, 'aria-invalid': error ? true : undefined })}
    {(error || hint) && <p id={id + 'd'} className={error ? 'error' : 'hint'}>{error || hint}</p>}</div>;
}

/** A form that sends its fields, puts server messages under them, and moves to the first one. */
export function Form({ children, submit, button }: { children: (fields: Record<string, string>) => ReactNode; submit: (values: Record<string, string>) => Promise<void>; button: string }) {
  const { busy, error, run } = useAction();
  const id = useId();
  useEffect(() => { if (error) document.getElementById(id)?.querySelector<HTMLElement>('[aria-invalid]')?.focus(); }, [error, id]);
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const values = Object.fromEntries([...new FormData(e.currentTarget)].map(([k, v]) => [k, String(v)]));
    void run(() => submit(values));
  };
  return <form id={id} onSubmit={onSubmit} noValidate>{children(error?.fields ?? {})}
    {error && <p className="error" role="alert">{error.message}</p>}<button className="button primary" disabled={busy}>{busy ? 'Please wait' : button}</button></form>;
}
