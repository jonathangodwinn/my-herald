// Companion sprite sheets, cut from the original GIFs and registered so the desk stays planted from
// frame to frame (the originals drifted by up to 15px) with a transparent gutter around each frame.
// Per cat: pickupFrames are played once to lift the quill (and backwards to put it down);
// writingFrames are her quill-on-paper poses. A frame listed twice is chosen more often; one listed
// once is a rare happy flourish. The writing is a random walk over them (littleScribeTimeline.js).
import laurelSheet from '../../assets/little-scribe/laurel.webp';
import marmaladeSheet from '../../assets/little-scribe/marmalade.webp';
import emberSheet from '../../assets/little-scribe/ember.webp';
import honeySheet from '../../assets/little-scribe/honey.webp';
import mochaSheet from '../../assets/little-scribe/mocha.webp';
import lumenSheet from '../../assets/little-scribe/lumen.webp';
import biscuitSheet from '../../assets/little-scribe/biscuit.webp';

export const SCRIBE_CATS = [
  { id: 'laurel', name: 'Laurel', url: laurelSheet, frames: 9, width: 302, height: 306, frameMs: 115, idleFrame: 0, blinkFrame: 1, sleepFrame: 8, pickupFrames: [1, 2], writingFrames: [3, 4, 5, 4, 3, 4, 5, 6] },
  { id: 'marmalade', name: 'Marmalade', url: marmaladeSheet, frames: 9, width: 298, height: 306, frameMs: 125, idleFrame: 0, blinkFrame: 1, sleepFrame: 8, pickupFrames: [1], writingFrames: [2, 3, 4, 5, 4, 3] },
  { id: 'ember', name: 'Ember', url: emberSheet, frames: 9, width: 306, height: 275, frameMs: 115, idleFrame: 1, blinkFrame: 7, sleepFrame: 8, pickupFrames: [2, 3], writingFrames: [4, 5, 4, 5, 6, 7] },
  { id: 'honey', name: 'Honey', url: honeySheet, frames: 9, width: 306, height: 276, frameMs: 140, idleFrame: 1, blinkFrame: 4, sleepFrame: 8, pickupFrames: [2], writingFrames: [3, 4, 5, 4, 6, 7] },
  { id: 'mocha', name: 'Mocha', url: mochaSheet, frames: 9, width: 298, height: 306, frameMs: 170, idleFrame: 0, blinkFrame: 1, sleepFrame: 1, pickupFrames: [1, 2], writingFrames: [3, 4, 3, 5, 6, 7] },
  { id: 'lumen', name: 'Lumen', url: lumenSheet, frames: 9, width: 306, height: 204, frameMs: 170, idleFrame: 1, blinkFrame: 8, sleepFrame: 0, pickupFrames: [2], writingFrames: [3, 4, 5, 4, 3, 6, 7] },
  { id: 'biscuit', name: 'Biscuit', url: biscuitSheet, frames: 9, width: 306, height: 167, frameMs: 240, idleFrame: 2, blinkFrame: 3, sleepFrame: 0, pickupFrames: [3], writingFrames: [4, 5, 6, 5, 4, 7] },
];

export const DEFAULT_SCRIBE_CAT = 'laurel';
export function findScribeCat(id) {
  return SCRIBE_CATS.find(cat => cat.id === id) || SCRIBE_CATS.find(cat => cat.id === DEFAULT_SCRIBE_CAT);
}
export function nextScribeCat(id) {
  const index = SCRIBE_CATS.findIndex(cat => cat.id === id);
  return SCRIBE_CATS[(index + 1) % SCRIBE_CATS.length];
}
