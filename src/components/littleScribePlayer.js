// The Little Scribe's animation director. The original sprite artwork is deliberately kept
// intact; this module choreographs its existing poses into a more natural writing performance.
export const IDLE_AFTER_MS = 1_850;
export const SLEEP_AFTER_MS = 48_000;
export const PAGE_ANIMATION_MS = 920;
export const IDLE_BLINK_MIN_MS = 3_800;
export const IDLE_BLINK_MAX_MS = 6_200;

export const WRITING_CHOREOGRAPHIES = [
  [1, 2, 3, 4, 5, 4, 3, 2],
  [2, 3, 4, 6, 5, 4, 3, 2, 1],
  [1, 4, 5, 6, 5, 4, 3, 2, 6, 7, 8, 7],
  [2, 1, 3, 4, 5, 6, 5, 4, 3, 7, 8, 7, 6, 5]
];
const PAGE_GESTURE = [6, 7, 8, 7, 6, 5, 4, 3];

export function createScribePlayer({
  frames,
  frameMs = 92,
  onFrame = () => {},
  onState = () => {},
  onPage = () => {},
  reducedMotion = false,
  idleAfterMs = IDLE_AFTER_MS,
  sleepAfterMs = SLEEP_AFTER_MS,
  pageAnimationMs = PAGE_ANIMATION_MS,
  random = Math.random
}) {
  const frameCount = Math.max(1, Math.floor(Number(frames) || 1));
  const baseFrameMs = Math.max(55, Math.min(120, Math.floor(Number(frameMs) || 92)));
  let current = 0;
  let state = 'rest';
  let writingTimer = null;
  let idleTimer = null;
  let sleepTimer = null;
  let blinkTimer = null;
  let blinkReleaseTimer = null;
  let pageGestureTimer = null;
  let pageTimer = null;
  let destroyed = false;
  let resumeWritingAfterPage = false;
  let sequence = [];
  let sequenceIndex = 0;
  let lastSequenceIndex = -1;

  const show = (index, blendMs = 42) => {
    current = Math.max(0, Math.min(frameCount - 1, Math.floor(index)));
    onFrame(current, reducedMotion ? 0 : blendMs);
  };
  const setState = next => {
    if (state === next) return;
    state = next;
    onState(next);
  };
  const clearTimer = timer => {
    if (timer !== null) clearTimeout(timer);
    return null;
  };
  const stopWriting = () => {
    writingTimer = clearTimer(writingTimer);
  };
  const stopBlinking = () => {
    blinkTimer = clearTimer(blinkTimer);
    blinkReleaseTimer = clearTimer(blinkReleaseTimer);
  };
  const chooseSequence = () => {
    const count = WRITING_CHOREOGRAPHIES.length;
    let next = Math.floor(random() * count) % count;
    if (count > 1 && next === lastSequenceIndex) {
      next = (next + 1 + Math.floor(random() * (count - 1))) % count;
    }
    lastSequenceIndex = next;
    sequence = WRITING_CHOREOGRAPHIES[next].filter(index => index < frameCount);
    if (!sequence.length) sequence = [Math.max(0, frameCount - 1)];
    sequenceIndex = 0;
  };
  const scheduleWritingFrame = () => {
    if (destroyed || state !== 'writing' || reducedMotion) return;
    if (sequenceIndex >= sequence.length) chooseSequence();
    show(sequence[sequenceIndex++], 36);
    writingTimer = setTimeout(
      scheduleWritingFrame,
      Math.round(baseFrameMs * (.78 + random() * .42))
    );
  };
  const startWriting = () => {
    if (destroyed) return;
    stopBlinking();
    stopWriting();
    setState('writing');
    if (reducedMotion) {
      show(Math.min(frameCount - 1, Math.max(1, Math.floor(frameCount / 2))), 0);
      return;
    }
    chooseSequence();
    scheduleWritingFrame();
  };
  const scheduleBlink = () => {
    if (destroyed || state !== 'idle' || reducedMotion || frameCount < 2) return;
    const wait = IDLE_BLINK_MIN_MS + Math.floor(
      random() * (IDLE_BLINK_MAX_MS - IDLE_BLINK_MIN_MS)
    );
    blinkTimer = setTimeout(() => {
      blinkTimer = null;
      if (destroyed || state !== 'idle') return;
      show(1, 60);
      blinkReleaseTimer = setTimeout(() => {
        blinkReleaseTimer = null;
        if (!destroyed && state === 'idle') show(0, 70);
        scheduleBlink();
      }, 170);
    }, wait);
  };
  const enterSleep = () => {
    if (destroyed) return;
    sleepTimer = null;
    stopBlinking();
    setState('sleeping');
    show(frameCount > 1 ? 1 : 0, 80);
  };
  const enterIdle = () => {
    if (destroyed || state === 'fetching') return;
    idleTimer = null;
    stopWriting();
    setState('idle');
    show(0, 90);
    scheduleBlink();
    sleepTimer = setTimeout(enterSleep, Math.max(1_000, sleepAfterMs));
  };

  function pulse() {
    if (destroyed) return;
    if (state === 'fetching') {
      resumeWritingAfterPage = true;
      return;
    }
    idleTimer = clearTimer(idleTimer);
    sleepTimer = clearTimer(sleepTimer);
    if (state !== 'writing') startWriting();
    idleTimer = setTimeout(enterIdle, Math.max(250, idleAfterMs));
  }

  function newPage() {
    if (destroyed) return;
    resumeWritingAfterPage = state === 'writing';
    stopWriting();
    stopBlinking();
    idleTimer = clearTimer(idleTimer);
    sleepTimer = clearTimer(sleepTimer);
    pageGestureTimer = clearTimer(pageGestureTimer);
    pageTimer = clearTimer(pageTimer);
    setState('fetching');
    onPage(true);

    let gestureIndex = 0;
    const playGesture = () => {
      if (destroyed || state !== 'fetching' || gestureIndex >= PAGE_GESTURE.length) return;
      show(Math.min(frameCount - 1, PAGE_GESTURE[gestureIndex++]), 38);
      pageGestureTimer = setTimeout(playGesture, Math.max(65, Math.round(baseFrameMs * .9)));
    };
    playGesture();
    pageTimer = setTimeout(() => {
      pageTimer = null;
      pageGestureTimer = clearTimer(pageGestureTimer);
      if (destroyed) return;
      onPage(false);
      if (resumeWritingAfterPage) {
        resumeWritingAfterPage = false;
        startWriting();
        idleTimer = setTimeout(enterIdle, Math.max(250, idleAfterMs));
      } else {
        setState('idle');
        show(0, 90);
        scheduleBlink();
        sleepTimer = setTimeout(enterSleep, Math.max(1_000, sleepAfterMs));
      }
    }, Math.max(400, pageAnimationMs));
  }

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    stopWriting();
    stopBlinking();
    idleTimer = clearTimer(idleTimer);
    sleepTimer = clearTimer(sleepTimer);
    pageGestureTimer = clearTimer(pageGestureTimer);
    pageTimer = clearTimer(pageTimer);
  }

  return {
    pulse,
    newPage,
    destroy,
    get frame() { return current; },
    get state() { return state; },
    get writing() { return state === 'writing'; }
  };
}
