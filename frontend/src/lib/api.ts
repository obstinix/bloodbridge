'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

export type Group = 'O-' | 'O+' | 'A-' | 'A+' | 'B-' | 'B+' | 'AB-' | 'AB+';
export type Urgency = 'critical' | 'urgent' | 'routine';
export type Level = 'critical' | 'low' | 'adequate' | 'surplus';
export type RareType = 'bombay' | 'rhnull';
export type Role = 'donor' | 'hospital' | 'admin';

export interface Me {
  role: Role; name: string; email: string; phone: string | null; city: string; demo: boolean; verified: boolean;
  blood_group: Group; available: boolean; last_donation: string | null; eligible_from: string | null; donations: number; sex: 'male' | 'female'; birth_date: string;
  max_km: number | null; centre_id: number | null; rare_type: RareType | null; rare_confirmed: boolean; public_label: string | null; show_banner: boolean;
}
export interface BloodRequest { id: number; blood_group: Group; units: number; urgency: Urgency; needed_by: string; status: 'open' | 'fulfilled' | 'cancelled'; created_at: string; hospital: string; city: string }
export interface Opportunity extends BloodRequest { distance_km: number; offered: boolean }
export interface Donation { id: number; date: string; status: 'scheduled' | 'completed' | 'cancelled'; slot: string | null; centre: { name: string; city: string } | null }
export interface Centres { centres: { id: number; name: string; city: string }[]; slots: string[] }
export interface Match { city: string; donors: number; distance_km: number }
export interface StaffRequest extends BloodRequest {
  closed_at: string | null; contact: string | null; notes: string | null; donors_ready: number | null;
  offers: { name: string; phone: string; blood_group: Group; city: string }[]; stock: { blood_group: Group; units: number }[];
}
export interface RareGroup { type: Group | RareType; name: string; donors: number | null; confirmed: boolean | null; cities: { city: string; donors: number | null }[] }
export interface Card { code: string; name: string; blood_group: Group; since: string; confirmed_by_staff: boolean; donations: number }
export interface StockGroup { blood_group: Group; units: number; target: number; level: Level; requested: number; changed_at: string | null }
export interface Activity { kind: 'request' | 'issued' | 'donation' | 'stock'; blood_group: Group; units: number; at: string }
export interface Overview {
  demo: boolean; at: string; groups: StockGroup[]; hospitals: string[]; requests: (BloodRequest & { donors_ready: number | null })[]; activity: Activity[];
  totals: { donors: number; hospitals: number; open_requests: number; donations: number; fulfilled: number };
}

const BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:5000';
const KEY = 'bloodbridge.token';
export const token = {
  get: () => (typeof window === 'undefined' ? null : localStorage.getItem(KEY)),
  set: (t: string) => localStorage.setItem(KEY, t),
  clear: () => localStorage.removeItem(KEY),
};

export class ApiError extends Error {
  constructor(public status: number, message: string, public fields: Record<string, string> = {}) { super(message); }
}

export async function api<T = void>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response;
  const auth = token.get();
  try {
    res = await fetch(`${BASE}/api${path}`, {
      method, signal: AbortSignal.timeout(30_000), body: body === undefined ? undefined : JSON.stringify(body),
      headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...(auth ? { Authorization: `Bearer ${auth}` } : {}) },
    });
  } catch {
    throw new ApiError(0, 'BloodBridge cannot reach its server. Check your connection, then try again.');
  }
  const data = res.status === 204 ? undefined : await res.json().catch(() => null);
  if (!res.ok) {
    if (res.status === 401 && auth && path !== '/login') { token.clear(); window.dispatchEvent(new Event('signed-out')); }
    throw new ApiError(res.status, data?.error ?? 'The server had a problem. Please try again.', data?.fields);
  }
  return data as T;
}

export const REFRESH_SECONDS = 20;

/** Loads a path, then refreshes it while the page is visible. Old data stays on screen if a refresh fails. */
export function useApi<T>(path: string | null) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState<ApiError>();
  const [updatedAt, setUpdatedAt] = useState<Date>();
  const latest = useRef(0);
  const reload = useCallback(async () => {
    if (!path) return;
    const mine = ++latest.current;
    try {
      const next = await api<T>('GET', path);
      if (mine === latest.current) { setData(next); setError(undefined); setUpdatedAt(new Date()); }
    } catch (e) {
      if (mine === latest.current) setError(e as ApiError);
    }
  }, [path]);
  useEffect(() => {
    void reload();
    const refresh = () => { if (document.visibilityState === 'visible') void reload(); };
    const timer = setInterval(refresh, REFRESH_SECONDS * 1000);
    document.addEventListener('visibilitychange', refresh);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', refresh); latest.current++; };
  }, [reload]);
  return { data, error, updatedAt, reload };
}
