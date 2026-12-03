import { buildWritingTimeline, frameTransform, sequenceKeyframes, timelineKeyframes } from './littleScribeTimeline.js';

/**
 * Plays the cat's frames by sliding a sprite strip behind a window, using the Web Animations API.
 * Transform animations run on the compositor, so they keep going smoothly while the editor is busy
 * (timer-driven frames used to starve while a key was held). Nothing else about the cat or her desk
 * ever moves: only which frame of the strip is in the window.
 */
export function createStripDriver(strip, cat, reducedMotion = false) {
  const canAnimate = !reducedMotion && typeof strip.animate === 'function';
  let animation = null;
  let token = 0;

  const show = frame => { strip.style.transform = frameTransform(frame, cat.frames); };
  const stop = () => { token += 1; if (animation) { animation.cancel(); animation = null; } };

  const playOnce = (sequence, stepMs, done) => {
    stop();
    if (!sequence.length) { done?.(); return; }
    if (!canAnimate) { show(sequence[sequence.length - 1]); done?.(); return; }
    const mine = token;
    animation = strip.animate(sequenceKeyframes(sequence, cat.frames), { duration: sequence.length * stepMs, fill: 'forwards' });
    animation.onfinish = () => {
      if (mine !== token) return;
      show(sequence[sequence.length - 1]);
      stop();
      done?.();
    };
  };

  const loopWriting = () => {
    stop();
    if (!canAnimate) { show(cat.writingFrames[Math.floor(cat.writingFrames.length / 2)]); return; }
    const timeline = buildWritingTimeline({ frames: cat.writingFrames, frameMs: cat.frameMs });
    animation = strip.animate(timelineKeyframes(timeline, cat.frames), { duration: timeline.durationMs, iterations: Infinity });
  };

  return {
    showFrame: frame => { stop(); show(frame); },
    startWriting: ({ skipPickup = false } = {}) => (skipPickup ? loopWriting() : playOnce(cat.pickupFrames, cat.frameMs, loopWriting)),
    putPenDown: () => playOnce([...cat.pickupFrames].reverse(), cat.frameMs, () => show(cat.idleFrame)),
    playGesture: (sequence, stepMs) => playOnce(sequence, stepMs),
    destroy: stop
  };
}
