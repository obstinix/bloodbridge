import type { Activity, Group } from './api';

export const GROUPS: Group[] = ['O-', 'O+', 'A-', 'A+', 'B-', 'B+', 'AB-', 'AB+'];
/** With a real minus sign. */
export const nice = (g: string) => g.replace('-', '\u2212');
/** "O−" is read aloud as "O minus" or skipped, so screen readers get the full name. */
export const spoken = (g: string) => g.replace('-', ' negative').replace('+', ' positive');
export const plural = (n: number, one: string, many = one + 's') => `${n.toLocaleString('en-IN')} ${n === 1 ? one : many}`;

const at = (iso: string) => new Date(iso.length === 10 ? iso + 'T00:00' : iso);
export const day = (iso: string) => at(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
export const time = (d: Date) => d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
export const isoDay = (offset = 0) => { const d = new Date(); d.setDate(d.getDate() + offset); return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 10); };
export const daysFrom = (iso: string) => Math.round((at(isoDay()).getTime() - at(iso).getTime()) / 86_400_000);

export function ago(iso: string) {
  const minutes = Math.max(0, Math.round((Date.now() - at(iso).getTime()) / 60_000));
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 24 * 60) return `${Math.round(minutes / 60)} h ago`;
  return minutes < 48 * 60 ? 'yesterday' : `${Math.round(minutes / 1440)} days ago`;
}
export const by = (iso: string) => { const n = -daysFrom(iso); return n < 0 ? `was needed ${day(iso)}` : n === 0 ? 'needed today' : n === 1 ? 'needed tomorrow' : `needed by ${day(iso)}`; };
export const place = (km: number, city: string) => (km ? `${city}, about ${km.toLocaleString('en-IN')} km` : `${city}, your city`);

export const describe = (a: Activity) =>
  a.kind === 'request' ? `${nice(a.blood_group)} request, ${plural(a.units, 'unit')}`
    : a.kind === 'issued' ? `${nice(a.blood_group)} issued, ${plural(a.units, 'unit')}`
      : a.kind === 'donation' ? `${nice(a.blood_group)} donation received` : `${nice(a.blood_group)} stock ${a.units < 0 ? 'reduced' : 'added'}`;
