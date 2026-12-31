import { getProject, types } from '@theatre/core';
import state from './timeline.json';

/** The camera and the scene, keyed along the story in timeline.json. ScrollTrigger says where the story is. */
export const sheet = getProject('BloodBridge', { state }).sheet('Landing');
const n = (start: number, from = -20, to = 20) => types.number(start, { range: [from, to] });
export const script = {
  camera: sheet.object('Camera', { x: n(0), y: n(0), z: n(10), lookY: n(0) }),
  drop: sheet.object('Drop', { travel: n(0, 0, 1), stretch: n(0, 0, 1), size: n(1, 0, 2), ripple: n(1, 0, 3) }),
  flow: sheet.object('Flow', { grow: n(0, 0, 2), morph: n(0, 0, 1), speed: n(0.05, 0, 1), arrive: n(0, 0, 1), alpha: n(1, 0, 1) }),
  bridge: sheet.object('Bridge', { alpha: n(0, 0, 1) }),
  mark: sheet.object('Mark', { alpha: n(0, 0, 1), fall: n(1, 0, 1), ring: n(0, 0, 2), turn: n(0) }),
  veil: sheet.object('Veil', { alpha: n(1, 0, 1) }),
};
