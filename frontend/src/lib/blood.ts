import type { Group } from './api';
import { GROUPS } from './format';

const antigens = (g: Group) => [...g.replace('O', '').replace('-', '')];
/** Red cells: the donor may carry no A, B or RhD antigen that the patient lacks. The same rule as backend/bloodbridge/rules.py. */
export const canGive = (donor: Group, patient: Group) => antigens(donor).every((a) => antigens(patient).includes(a));
export const receivers = (donor: Group) => GROUPS.filter((p) => canGive(donor, p));
export const givers = (patient: Group) => GROUPS.filter((d) => canGive(d, patient));

/** The colour of each ABO group, the same as the variables in globals.css. Written out for pictures and the 3D scene, which can not read variables. */
export const HEX = { O: '#C41E3A', A: '#E8A838', B: '#38A8E8', AB: '#AA68EF' };
export const family = (g: Group) => g.slice(0, -1) as keyof typeof HEX;
/** For words and thin lines, where crimson itself is too dark to read. */
export const hue = (g: Group) => ({ O: 'var(--crimson-text)', A: 'var(--blood-a)', B: 'var(--blood-b)', AB: 'var(--blood-ab)' })[family(g)];
