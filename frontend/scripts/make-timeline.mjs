// Writes the landing page's timeline in Theatre.js's own saved format, from the table below.
// Each line is one value and its keys: [position in the story, value]. 0 the drop, 1 the eight, 2 the bridge, 3 the arrival, 4 at rest.
// node scripts/make-timeline.mjs          (in development, ?studio on the landing page opens the same timeline in the Theatre.js studio)
import { writeFileSync } from 'node:fs';

const TIMELINE = {
  Camera: {
    x: [[0, 0], [1, 0], [2, 0], [2.3, 0], [3, 0], [4, 0.25]],
    y: [[0, 0], [1, 0], [2, 0], [2.3, 0], [2.65, -0.9], [3, 0], [4, 0.1]],
    z: [[0, 10], [1, 10], [2, 10], [2.3, 9.7], [3, 0.6], [4, -0.2]],
    lookY: [[0, 0], [2.3, 0], [2.65, -0.3], [3, 0], [4, 0]],
  },
  Drop: {
    // It hangs, lets go, and rises to where the streams begin while the view falls with it
    travel: [[0, 0], [0.14, 0.02], [0.72, 1], [4, 1]],
    stretch: [[0, 0], [0.2, 0.25], [0.55, 0.5], [0.95, 0], [4, 0]],
    size: [[0, 1], [0.2, 1.02], [0.72, 0.34], [1.3, 0.34], [1.62, 0], [4, 0]],
    ripple: [[0, 1], [0.6, 1.3], [1, 0.8], [4, 0.8]],
  },
  Flow: {
    grow: [[0, 0], [0.56, 0], [1, 1.04], [4, 1.04]],
    morph: [[0, 0], [1.3, 0], [2, 1], [4, 1]],
    speed: [[0, 0.05], [1, 0.05], [1.65, 0.11], [2.2, 0.075], [3, 0.016], [4, 0.008]],
    arrive: [[0, 0], [2.55, 0], [2.9, 1], [4, 1]],
    alpha: [[0, 1], [2.42, 1], [2.75, 0], [4, 0]],
  },
  Bridge: { alpha: [[0, 0], [1.5, 0], [1.95, 1], [2.45, 1], [2.72, 0], [4, 0]] },
  Mark: {
    alpha: [[0, 0], [2.5, 0], [2.85, 1], [4, 1]],
    fall: [[0, 1], [2.86, 1], [3.08, 0], [4, 0]],
    ring: [[0, 0], [3.06, 0], [3.4, 1], [4, 1.3]],
    turn: [[0, -0.9], [2.5, -0.9], [3.1, -0.46], [4, -0.2]],
  },
  Veil: { alpha: [[0, 1], [3.45, 1], [3.95, 0], [4, 0]] },
};

const track = (name, keys) => ({
  type: 'BasicKeyframedTrack', __debugName: name,
  // Level handles at every key, so each value rests there before it moves on
  keyframes: keys.map(([position, value], i) => ({ id: `${name.replace(/\W/g, '')}${i}`, position, connectedRight: true, handles: [0.5, 1, 0.5, 0], type: 'bezier', value })),
});
const tracksByObject = {}, staticOverrides = {};
for (const [object, props] of Object.entries(TIMELINE)) {
  tracksByObject[object] = { trackData: {}, trackIdByPropPath: {} };
  staticOverrides[object] = {};
  for (const [prop, keys] of Object.entries(props)) {
    const id = `${object}${prop}`;
    tracksByObject[object].trackData[id] = track(`${object}:["${prop}"]`, keys);
    tracksByObject[object].trackIdByPropPath[`["${prop}"]`] = id;
  }
}
const state = { sheetsById: { Landing: { staticOverrides: { byObject: staticOverrides }, sequence: { subUnitsPerUnit: 30, length: 4, type: 'PositionalSequence', tracksByObject } } }, definitionVersion: '0.4.0', revisionHistory: ['landing-1'] };
writeFileSync(new URL('../src/components/Landing/timeline.json', import.meta.url), JSON.stringify(state, null, 1) + '\n');
console.log(Object.values(TIMELINE).reduce((n, p) => n + Object.keys(p).length, 0), 'values');
