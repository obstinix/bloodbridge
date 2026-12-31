import type { Group } from './api';
import { GROUPS } from './format';

const antigens = (g: Group) => [...g.replace('O', '').replace('-', '')];
export const canGive = (donor: Group, patient: Group) => antigens(donor).every((a) => antigens(patient).includes(a));
export const receivers = (donor: Group) => GROUPS.filter((p) => canGive(donor, p));
export const givers = (patient: Group) => GROUPS.filter((d) => canGive(d, patient));

export const BLOOD = '#C4142C', BLOOD_DEEP = '#7E0A1C';
export const family = (g: Group) => g.slice(0, -1) as 'O' | 'A' | 'B' | 'AB';
export const hue = (g: Group) => ({ O: 'var(--crimson-text)', A: 'var(--blood-a)', B: 'var(--blood-b)', AB: 'var(--blood-ab)' })[family(g)];
