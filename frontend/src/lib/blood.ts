import type { Group } from './api';
import { GROUPS } from './format';

const antigens = (g: Group) => [...g.replace('O', '').replace('-', '')];
/** Red cells: the donor may carry no A, B or RhD antigen that the patient lacks. The same rule as backend/bloodbridge/rules.py. */
export const canGive = (donor: Group, patient: Group) => antigens(donor).every((a) => antigens(patient).includes(a));
export const receivers = (donor: Group) => GROUPS.filter((p) => canGive(donor, p));
export const givers = (patient: Group) => GROUPS.filter((d) => canGive(d, patient));

/** Blood is red in every group. The colours below belong to labels, tags and the markers on a cell, never to the blood itself. */
export const BLOOD = '#C4142C', BLOOD_DEEP = '#7E0A1C';
export const family = (g: Group) => g.slice(0, -1) as 'O' | 'A' | 'B' | 'AB';
/** For words and thin lines, where crimson itself is too dark to read. */
export const hue = (g: Group) => ({ O: 'var(--crimson-text)', A: 'var(--blood-a)', B: 'var(--blood-b)', AB: 'var(--blood-ab)' })[family(g)];
