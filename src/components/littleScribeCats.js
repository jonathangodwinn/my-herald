// The original sprite sheets are preserved. Each companion has a one-off quill pickup
// sequence followed by a smaller steady-writing loop, plus her own awake/blink/sleep poses.
import laurelSheet from '../../assets/little-scribe/laurel.webp';
import marmaladeSheet from '../../assets/little-scribe/marmalade.webp';
import emberSheet from '../../assets/little-scribe/ember.webp';
import honeySheet from '../../assets/little-scribe/honey.webp';
import mochaSheet from '../../assets/little-scribe/mocha.webp';
import lumenSheet from '../../assets/little-scribe/lumen.webp';
import biscuitSheet from '../../assets/little-scribe/biscuit.webp';

export const SCRIBE_CATS = [
  { id: 'laurel', name: 'Laurel', url: laurelSheet, frames: 9, width: 296, height: 300, frameMs: 115, idleFrame: 0, blinkFrame: 1, sleepFrame: 5, pickupFrames: [2, 3], writingFrames: [4, 5, 4, 6, 5, 4] },
  { id: 'marmalade', name: 'Marmalade', url: marmaladeSheet, frames: 9, width: 295, height: 300, frameMs: 125, idleFrame: 0, blinkFrame: 1, sleepFrame: 3, pickupFrames: [2, 3], writingFrames: [4, 5, 6, 5, 4] },
  { id: 'ember', name: 'Ember', url: emberSheet, frames: 9, width: 300, height: 269, frameMs: 115, idleFrame: 1, blinkFrame: 7, sleepFrame: 8, pickupFrames: [2, 3], writingFrames: [4, 5, 4, 6, 7, 6] },
  { id: 'honey', name: 'Honey', url: honeySheet, frames: 9, width: 300, height: 280, frameMs: 140, idleFrame: 1, blinkFrame: 4, sleepFrame: 8, pickupFrames: [2], writingFrames: [3, 4, 5, 6, 5, 4] },
  { id: 'mocha', name: 'Mocha', url: mochaSheet, frames: 9, width: 292, height: 300, frameMs: 170, idleFrame: 0, blinkFrame: 1, sleepFrame: 5, pickupFrames: [1, 2], writingFrames: [3, 4, 3, 6, 7, 6] },
  { id: 'lumen', name: 'Lumen', url: lumenSheet, frames: 9, width: 300, height: 195, frameMs: 170, idleFrame: 1, blinkFrame: 8, sleepFrame: 0, pickupFrames: [2], writingFrames: [3, 4, 3, 5, 6, 5] },
  { id: 'biscuit', name: 'Biscuit', url: biscuitSheet, frames: 9, width: 300, height: 157, frameMs: 240, idleFrame: 2, blinkFrame: 3, sleepFrame: 6, pickupFrames: [3], writingFrames: [4, 5, 4, 7, 8, 7] },
];

export const DEFAULT_SCRIBE_CAT = 'laurel';

export function findScribeCat(id) {
  return SCRIBE_CATS.find(cat => cat.id === id) || SCRIBE_CATS.find(cat => cat.id === DEFAULT_SCRIBE_CAT);
}

export function nextScribeCat(id) {
  const index = SCRIBE_CATS.findIndex(cat => cat.id === id);
  return SCRIBE_CATS[(index + 1) % SCRIBE_CATS.length];
}
