import type { Group } from './api';
import { GROUPS } from './format';

const antigens = (g: Group) => [...g.replace('O', '').replace('-', '')];
/** Red cells: the donor may carry no A, B or RhD antigen that the patient lacks. The same rule as backend/bloodbridge/rules.py. */
export const canGive = (donor: Group, patient: Group) => antigens(donor).every((a) => antigens(patient).includes(a));
export const receivers = (donor: Group) => GROUPS.filter((p) => canGive(donor, p));
export const givers = (patient: Group) => GROUPS.filter((d) => canGive(d, patient));
