import { useCallback, useEffect, useRef, useState } from 'react';

export type Group = 'O-' | 'O+' | 'A-' | 'A+' | 'B-' | 'B+' | 'AB-' | 'AB+';
export type Urgency = 'critical' | 'urgent' | 'routine';
export interface GroupInfo { blood_group: Group; units: number; requested: number; can_give_to: Group[]; can_receive_from: Group[] }
export interface Summary { groups: GroupInfo[]; open_requests: number; cities: string[]; rules: { min_age: number; max_age: number; interval_days: { male: number; female: number } }; demo: boolean }
export interface Me {
  role: 'donor' | 'hospital' | 'admin'; name: string; email: string; phone: string | null; city: string; demo: boolean;
  blood_group: Group; available: boolean; last_donation: string | null; eligible_from: string | null; donations: number; verified: boolean;
}
export interface Donation { id: number; date: string; status: 'scheduled' | 'completed' | 'cancelled' }
export interface BloodRequest { id: number; blood_group: Group; units: number; urgency: Urgency; needed_by: string; status: 'open' | 'fulfilled' | 'cancelled'; hospital: string; city: string }
export interface Opportunity extends BloodRequest { distance_km: number; offered: boolean }
export interface StaffRequest extends BloodRequest { offers: { name: string; phone: string; blood_group: Group; city: string }[]; stock: { blood_group: Group; units: number }[] }
export interface Match { city: string; donors: number; distance_km: number }
export interface Overview {
  hospitals: { id: number; name: string; email: string; phone: string; city: string; verified: boolean }[];
  donations: (Donation & { name: string; phone: string; blood_group: Group; city: string })[];
  stock: { blood_group: Group; units: number; issued_per_week: number }[];
  changes: { at: string; blood_group: Group; change: number; reason: string }[]; donors: number;
}

const BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:5000';
const KEY = 'bloodbridge.token';
export const token = { get: () => localStorage.getItem(KEY), set: (t: string) => localStorage.setItem(KEY, t), clear: () => localStorage.removeItem(KEY) };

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

/** Loads a path, reloads on demand, and refreshes every 20 seconds while the page is visible. */
export function useApi<T>(path: string) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState<ApiError>();
  const latest = useRef(0);
  const reload = useCallback(async () => {
    const mine = ++latest.current;
    try {
      const next = await api<T>('GET', path);
      if (mine === latest.current) { setData(next); setError(undefined); }
    } catch (e) {
      if (mine === latest.current) setError(e as ApiError);
    }
  }, [path]);
  useEffect(() => {
    void reload();
    const timer = setInterval(() => document.visibilityState === 'visible' && void reload(), 20_000);
    return () => { clearInterval(timer); latest.current++; };
  }, [reload]);
  return { data, error, reload };
}
