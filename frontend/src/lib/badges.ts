import type { Donation, Me } from './api';

export interface Badge { id: string; name: string; rule: string; have: number; need: number }

/** Every badge is counted from donations the blood bank recorded. */
export function badges(me: Me, donations: Donation[]): Badge[] {
  const dates = donations.filter((d) => d.status === 'completed').map((d) => new Date(d.date).getTime()).sort((a, b) => a - b);
  // The longest run of donations with no more than 200 days between them
  let run = dates.length ? 1 : 0, best = run;
  for (let i = 1; i < dates.length; i++) { run = dates[i] - dates[i - 1] <= 200 * 86_400_000 ? run + 1 : 1; best = Math.max(best, run); }
  const n = dates.length;
  return [
    { id: 'first', name: 'First Drop', rule: 'Give blood once', have: n, need: 1 },
    { id: 'steady', name: 'Steady Rhythm', rule: '3 donations, each within 200 days of the last', have: best, need: 3 },
    { id: 'five', name: 'High Five', rule: 'Give blood 5 times', have: n, need: 5 },
    { id: 'ten', name: 'Marathon Giver', rule: 'Give blood 10 times', have: n, need: 10 },
    { id: 'rare', name: 'Scarce Supply', rule: 'Give as an Rh-negative donor', have: me.blood_group.endsWith('-') ? Math.min(n, 1) : 0, need: 1 },
  ];
}
