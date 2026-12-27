'use client';

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { api, ApiError, token, useApi, type Me, type Overview } from './api';

interface Session {
  /** undefined while we find out, null when signed out */
  me: Me | null | undefined;
  error?: ApiError;
  refresh: () => Promise<void>;
  signIn: (entry: { token: string; user: Me }) => void;
  signOut: () => Promise<void>;
}
const SessionContext = createContext<Session>(null!);
export const useSession = () => useContext(SessionContext);

type Live = ReturnType<typeof useApi<Overview>> & { live: boolean };
const OverviewContext = createContext<Live>(null!);
/** Stock, totals and open requests, shared by everything on the page so it is fetched once. */
export const useOverview = () => useContext(OverviewContext);

export function Providers({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me | null>();
  const [error, setError] = useState<ApiError>();
  const overview = useApi<Overview>('/public/overview');

  const refresh = useCallback(async () => {
    if (!token.get()) { setMe(null); setError(undefined); return; }
    try { setMe(await api<Me>('GET', '/me')); setError(undefined); }
    catch (e) { if ((e as ApiError).status === 401) setMe(null); else setError(e as ApiError); }
  }, []);
  useEffect(() => {
    void refresh();
    const out = () => setMe(null);
    window.addEventListener('signed-out', out);
    return () => window.removeEventListener('signed-out', out);
  }, [refresh]);

  const signIn: Session['signIn'] = (entry) => { token.set(entry.token); setError(undefined); setMe(entry.user); };
  const signOut = async () => { await api('POST', '/logout').catch(() => {}); token.clear(); setMe(null); };
  return (
    <SessionContext.Provider value={{ me, error, refresh, signIn, signOut }}>
      <OverviewContext.Provider value={{ ...overview, live: !!overview.data && !overview.error }}>{children}</OverviewContext.Provider>
    </SessionContext.Provider>
  );
}
