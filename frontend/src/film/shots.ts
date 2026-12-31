/**
 * The camera, written as shots. Each says what is looked at, from which side, how much of it has to fit, with which lens,
 * and which part of the window it may use. The distance follows from that, so the same film is framed anew for a phone.
 */
export type Box = [left: number, top: number, right: number, bottom: number];
export interface Shot { p: number; at: [number, number, number]; side: number; rise: number; size: [number, number]; lens: number; open: number; roll?: number; wide: Box; phone: Box; focus?: number; fit?: boolean }
export interface View { eye: [number, number, number]; at: [number, number, number]; tan: number; shift: [number, number]; focus: number; open: number; roll: number }

const FULL: Box = [0, 0, 1, 1];
export const isPhone = (w: number, h: number) => w / h < 0.9;

/** Each chapter's word area and subject area. The tests read this too. */
export const AREAS: { words: { wide: Box; phone: Box }; subject: { wide: Box; phone: Box } }[] = [
  { words: { wide: [0.06, 0.2, 0.46, 0.92], phone: [0.06, 0.47, 0.94, 0.96] }, subject: { wide: [0.5, 0.04, 1, 0.96], phone: [0, 0.08, 1, 0.45] } },
  { words: { wide: [0.6, 0.24, 0.94, 0.84], phone: [0.06, 0.58, 0.94, 0.94] }, subject: { wide: [0.08, 0.1, 0.54, 0.9], phone: [0.08, 0.1, 0.92, 0.54] } },
  { words: { wide: [0.06, 0.14, 0.32, 0.9], phone: [0.06, 0.09, 0.94, 0.31] }, subject: { wide: [0.36, 0.0, 0.97, 1], phone: [0.02, 0.34, 0.98, 0.98] } },
  { words: { wide: [0.06, 0.3, 0.42, 0.9], phone: [0.06, 0.62, 0.94, 0.94] }, subject: { wide: [0.5, 0, 0.98, 1], phone: [0.1, 0.08, 0.9, 0.58] } },
  { words: { wide: [0.06, 0.1, 0.62, 0.45], phone: [0.06, 0.62, 0.94, 0.94] }, subject: { wide: [0, 0.47, 1, 0.95], phone: [0, 0.1, 1, 0.56] } },
  { words: { wide: [0.06, 0.6, 0.94, 0.94], phone: [0.06, 0.52, 0.94, 0.95] }, subject: { wide: [0.02, 0.05, 0.98, 0.55], phone: [0, 0.09, 1, 0.48] } },
  { words: { wide: [0.06, 0.14, 0.44, 0.9], phone: [0.06, 0.55, 0.94, 0.95] }, subject: { wide: [0.5, 0.04, 0.96, 0.94], phone: [0.06, 0.08, 0.94, 0.51] } },
];
const S = AREAS.map((a) => a.subject);

/** Where things stand in the second world: the eight vessels hang down side by side, and the chosen one bends to the right below. */
export const WORLD = { top: 40, bendAt: -16, bend: 14, run: 74, forward: 13, sealFrom: 24, sealTo: 40 };
const FLOOR = WORLD.bendAt - WORLD.bend, seal = WORLD.bend + (WORLD.sealFrom + WORLD.sealTo) / 2, Z = WORLD.forward;

/** Chapters 1 and 2, inside the first vessel. The first shot is the look the owner approved. */
export const INSIDE: Shot[] = [
  { p: 0, at: [-1.95, 0.22, -5], side: 0.07, rise: 0, size: [6.91, 3.89], lens: 26, open: 0.085, roll: -0.028, wide: FULL, phone: FULL, focus: 6.4 },
  { p: 0.55, at: [-1.5, 0.12, -8.1], side: 0.0, rise: 0.03, size: [6.6, 3.7], lens: 27, open: 0.085, roll: -0.02, wide: FULL, phone: FULL, focus: 6.2 },
  { p: 0.86, at: [-0.9, 0.06, -9.4], side: -0.12, rise: 0.05, size: [5.2, 2.9], lens: 33, open: 0.09, roll: 0, wide: FULL, phone: FULL },
  { p: 1.16, at: [0, 0, -11], side: -0.42, rise: 0.12, size: [1.05, 1.05], lens: 70, open: 0.05, roll: 0.02, ...S[1] },
  { p: 1.5, at: [0, 0, -11], side: -0.3, rise: 0.08, size: [0.94, 0.94], lens: 85, open: 0.045, roll: 0.015, ...S[1] },
  { p: 1.7, at: [0, 0, -11], side: -0.08, rise: 0.04, size: [1.0, 1.0], lens: 85, open: 0.045, roll: 0.0, ...S[1] },
  { p: 1.88, at: [1.9, 0.2, -11.2], side: 0.8, rise: 0.02, size: [2.6, 1.5], lens: 50, open: 0.08, roll: -0.01, wide: FULL, phone: FULL },
  { p: 2.04, at: [4.6, 0.3, -11.6], side: 1.3, rise: 0.0, size: [6.4, 3.7], lens: 36, open: 0.1, roll: -0.02, wide: FULL, phone: FULL },
];
/** Chapters 3 to 6 and the way into 7. `x` is where the chosen vessel stands in the row. */
export const outside = (x: number, r: number): Shot[] => [
  { p: 1.96, at: [x, 3, 0], side: -0.75, rise: 0.05, size: [r * 1.6, r * 1.6], lens: 50, open: 0.12, wide: FULL, phone: FULL },
  { p: 2.32, at: [0.6, 1.6, 0], side: -0.17, rise: -0.05, size: [36, 12], lens: 45, open: 0.8, roll: -0.017, ...S[2] },
  { p: 2.6, at: [0.6, 0, 0], side: -0.02, rise: 0, size: [34.5, 12], lens: 45, open: 0.7, roll: -0.01, ...S[2] },
  { p: 2.86, at: [0.8, -1.8, 0], side: 0.11, rise: 0.05, size: [33, 12], lens: 45, open: 0.6, roll: 0, ...S[2] },
  { p: 3.2, at: [x, -0.5, Z], side: 0.20, rise: 0.06, size: [9.4, 12], lens: 60, open: 0.3, roll: 0.012, ...S[3] },
  { p: 3.5, at: [x, -4.0, Z], side: 0.04, rise: 0.02, size: [8.2, 10.4], lens: 60, open: 0.28, roll: 0.006, ...S[3] },
  { p: 3.84, at: [x, -9.0, Z], side: -0.12, rise: -0.02, size: [7.6, 9.6], lens: 60, open: 0.28, roll: 0, ...S[3] },
  { p: 4.0, at: [x + 4.4, FLOOR + 5, Z], side: -0.12, rise: 0.02, size: [16, 12], lens: 56, open: 0.28, roll: -0.006, wide: [0.3, 0.1, 1, 0.95], phone: [0, 0.08, 1, 0.58] },
  { p: 4.2, at: [x + seal - 9, FLOOR, Z], side: -0.16, rise: 0.04, size: [30, 10.5], lens: 50, open: 0.3, roll: -0.01, ...S[4] },
  { p: 4.5, at: [x + seal - 3, FLOOR, Z], side: -0.04, rise: 0.03, size: [28, 10], lens: 50, open: 0.3, roll: 0, ...S[4] },
  { p: 4.86, at: [x + seal, FLOOR, Z], side: 0.03, rise: 0.05, size: [27, 10.5], lens: 48, open: 0.3, roll: 0, ...S[4] },
  { p: 5.2, at: [x + seal, FLOOR + 2.4, Z], side: 0.2, rise: 0.06, size: [30, 13], lens: 35, open: 0.4, roll: 0.008, ...S[5] },
  { p: 5.46, at: [x + seal + 0.8, FLOOR + 2.4, Z], side: 0.0, rise: 0.03, size: [27.5, 12.5], lens: 35, open: 0.4, roll: 0, ...S[5] },
  { p: 5.68, at: [x + seal + 2, FLOOR + 2.2, Z], side: -0.22, rise: 0.01, size: [25, 11.6], lens: 35, open: 0.4, roll: -0.01, ...S[5] },
  { p: 5.88, at: [x + seal + 7, FLOOR + 0.4, Z], side: -0.62, rise: 0.05, size: [14, 8], lens: 30, open: 0.25, roll: -0.02, wide: FULL, phone: FULL },
  { p: 6.1, at: [x + seal + 16, FLOOR, Z], side: -1.3, rise: 0.0, size: [8, 4.6], lens: 26, open: 0.2, roll: 0, wide: FULL, phone: FULL },
];

/** Numbers that pass through every shot with one speed on both sides of it, so the camera never stops or turns a corner. */
function through(ps: number[], vs: number[], p: number) {
  const n = ps.length; if (p <= ps[0]) return vs[0] + slope(ps, vs, 0) * (p - ps[0]) * 0; if (p >= ps[n - 1]) return vs[n - 1];
  let i = 0; while (i < n - 2 && p > ps[i + 1]) i++;
  const h = ps[i + 1] - ps[i], t = (p - ps[i]) / h, m0 = slope(ps, vs, i) * h, m1 = slope(ps, vs, i + 1) * h, t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * vs[i] + (t3 - 2 * t2 + t) * m0 + (-2 * t3 + 3 * t2) * vs[i + 1] + (t3 - t2) * m1;
}
function slope(ps: number[], vs: number[], i: number) {
  const n = ps.length; if (i === 0) return (vs[1] - vs[0]) / (ps[1] - ps[0]); if (i === n - 1) return (vs[n - 1] - vs[n - 2]) / (ps[n - 1] - ps[n - 2]);
  const h0 = ps[i] - ps[i - 1], h1 = ps[i + 1] - ps[i], d0 = (vs[i] - vs[i - 1]) / h0, d1 = (vs[i + 1] - vs[i]) / h1;
  if (d0 * d1 <= 0) return 0; // turns round here
  const w0 = 2 * h1 + h0, w1 = h1 + 2 * h0; return (w0 + w1) / (w0 / d0 + w1 / d1);
}

export function view(shots: Shot[], p: number, w: number, h: number): View {
  const phone = isPhone(w, h), aspect = w / h, ps = shots.map((s) => s.p);
  const one = shots.map((s) => {
    const tan = 18 / s.lens / Math.max(16 / 9, aspect), [l, t, r, b] = phone ? s.phone : s.wide;
    const dist = Math.max(s.size[1] / (2 * tan * (b - t)), s.size[0] / (2 * tan * aspect * (r - l)));
    const full = l === 0 && r === 1 && t === 0 && b === 1;
    return [...s.at, s.side, s.rise, Math.log(full && phone && !s.fit ? s.size[1] / (2 * tan) : dist), Math.log(tan), l + r - 1, 1 - t - b, s.open, s.roll ?? 0, s.focus ? Math.log(s.focus) : Math.log(dist)];
  });
  const [x, y, z, side, rise, far, tan, sx, sy, open, roll, focus] = one[0].map((_, k) => through(ps, one.map((o) => o[k]), p)), d = Math.exp(far), c = Math.cos(rise);
  return { at: [x, y, z], eye: [x + Math.sin(side) * c * d, y + Math.sin(rise) * d, z + Math.cos(side) * c * d], tan: Math.exp(tan), shift: [sx, sy], focus: Math.exp(focus), open, roll };
}
