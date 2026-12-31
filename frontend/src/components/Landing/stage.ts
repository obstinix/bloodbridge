import type { Group } from '@/lib/api';

/**
 * What the page tells the scene. The words are laid out by the browser and the scene is drawn to fit them,
 * so every stream ends beside its own line. It is a plain object, because the scene reads it on every frame.
 */
export interface Stage {
  /** Where the story is: 0 the drop, 1 the eight, 2 the bridge, 3 the arrival, 4 at rest. */
  position: number;
  /** The end of each stream, as parts of the window's width and height. */
  lanes: { x: number; y: number }[];
  /** The middle and foot of the bridge, and how far it reaches to the side and up. */
  arch: { x: number; y: number; rx: number; ry: number };
  /** Units held divided by the target, for each group in the usual order. */
  shares: number[];
  /** Groups to pick out. Nothing means all of them. */
  lit?: Group[];
  pointer: { x: number; y: number; on: boolean };
}
export const LANES = Array.from({ length: 8 }, (_, i) => ({ x: 0.36, y: 0.24 + i * 0.085 }));
export const stage: Stage = { position: 0, lanes: LANES, arch: { x: 0.5, y: 1, rx: 0.36, ry: 0.74 }, shares: Array(8).fill(0), pointer: { x: 0, y: 0, on: false } };

/** Where all eight streams begin, high on the right. On a phone the words need more of the width. */
export const source = (width: number) => ({ x: width <= 900 ? 0.93 : 0.8, y: 0.06 });
/** How thick the bridge is compared with its reach. In the logo it is 8 wide on a radius of 18. */
export const BAND = 8 / 18;
