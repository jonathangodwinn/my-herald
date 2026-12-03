// The Little Scribe's writing, as a long randomised timeline of frames.
//
// A short loop of a few frames is obviously a loop after a few seconds. Instead the timeline is a
// random walk over the cat's own quill-on-paper frames: never the same frame twice in a row, frames
// her list repeats are chosen more often (that is her rhythm), a frame listed once (her happy
// flourish) is rarer and held a little longer, and now and then she pauses to think. A new timeline
// is built for every writing session (about 45 seconds long) and handed to the browser as a
// compositor-driven animation, so it keeps running smoothly while the editor is busy.

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function buildWritingTimeline({ frames, frameMs, totalMs = 45_000, random = Math.random }) {
  const counts = new Map();
  frames.forEach(frame => counts.set(frame, (counts.get(frame) || 0) + 1));
  const kinds = [...counts.keys()];
  const mostCommon = Math.max(...counts.values());
  const steps = [];
  let at = 0;
  let previous = -1;
  while (at < totalMs) {
    const choices = kinds.length > 1 ? kinds.filter(frame => frame !== previous) : kinds;
    let roll = random() * choices.reduce((sum, frame) => sum + counts.get(frame), 0);
    let frame = choices[choices.length - 1];
    for (const candidate of choices) {
      roll -= counts.get(candidate);
      if (roll < 0) { frame = candidate; break; }
    }
    let hold = frameMs * (0.8 + random() * 0.55);
    if (counts.get(frame) === 1 && mostCommon > 1) hold *= 1.8;
    if (random() < 0.04) hold += frameMs * 3;
    steps.push({ frame, at, hold });
    at += hold;
    previous = frame;
  }
  return { steps, durationMs: at };
}

export function frameTransform(frame, frameCount) {
  return `translateX(${-(frame * 100) / frameCount}%)`;
}

/** Web Animations keyframes: each step holds its frame until the next one (a hard jump, no blending). */
export function timelineKeyframes(timeline, frameCount) {
  const keyframes = timeline.steps.map(step => ({
    offset: step.at / timeline.durationMs,
    transform: frameTransform(step.frame, frameCount),
    easing: 'steps(1, end)'
  }));
  keyframes.push({ offset: 1, transform: keyframes[0].transform });
  return keyframes;
}

/** A short one-shot run of frames; the caller sets the animation's duration (frames x step). */
export function sequenceKeyframes(sequence, frameCount) {
  const keyframes = sequence.map((frame, index) => ({
    offset: index / sequence.length,
    transform: frameTransform(frame, frameCount),
    easing: 'steps(1, end)'
  }));
  keyframes.push({ offset: 1, transform: keyframes[keyframes.length - 1].transform });
  return keyframes;
}
