// Little Scribe animation director.
// A typing burst lifts the quill once, then loops only the steady writing poses.
// Keyboard repeats keep the session alive without restarting the current animation.
export const IDLE_AFTER_MS = 5_000;
export const SLEEP_AFTER_MS = 24_000;
export const PAGE_ANIMATION_MS = 920;
export const IDLE_BLINK_INTERVAL_MS = 4_200;
export const BLINK_DURATION_MS = 180;

const PAGE_FRAME_MS = 92;
const PAGE_GESTURE = [6, 7, 8, 7, 6, 5, 4, 3];

export function isScribeKeyInput(event) {
  if (!event || event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return false;
  const key = String(event.key || '');
  return key.length === 1 || key === 'Enter' || key === 'Backspace' || key === 'Delete';
}

export function createScribePlayer({
  frames,
  frameMs = 120,
  idleFrame = 0,
  blinkFrame = 1,
  sleepFrame = 1,
  pickupFrames = [],
  writingFrames = [],
  onFrame = () => {},
  onState = () => {},
  onPage = () => {},
  reducedMotion = false,
  idleAfterMs = IDLE_AFTER_MS,
  sleepAfterMs = SLEEP_AFTER_MS,
  pageAnimationMs = PAGE_ANIMATION_MS
}) {
  const frameCount = Math.max(1, Math.floor(Number(frames) || 1));
  const clampFrame = value => Math.max(0, Math.min(frameCount - 1, Math.floor(Number(value) || 0)));
  const restingFrame = clampFrame(idleFrame);
  const sleepingFrame = clampFrame(sleepFrame);
  const blinkingFrame = clampFrame(blinkFrame);
  const frameInterval = Math.max(55, Math.min(300, Math.floor(Number(frameMs) || 120)));
  const validFrames = list => (Array.isArray(list) ? list : [])
    .map(clampFrame)
    .filter(value => value !== restingFrame);
  const startFrames = validFrames(pickupFrames).filter((value, index, values) => values.indexOf(value) === index);
  // Preserve deliberate repeated entries in the loop. They are part of the animation's rhythm.
  const steadyFrames = validFrames(writingFrames);
  const loopFrames = steadyFrames.length
    ? steadyFrames
    : Array.from({ length: frameCount }, (_, index) => index)
      .filter(index => index !== restingFrame && index !== sleepingFrame);

  let current = restingFrame;
  let state = 'idle';
  let writingIndex = 0;
  let writeTimer = null;
  let idleTimer = null;
  let sleepTimer = null;
  let blinkTimer = null;
  let blinkRestoreTimer = null;
  let pageGestureTimer = null;
  let pageTimer = null;
  let resumeWritingAfterPage = false;
  let destroyed = false;

  const show = index => {
    const next = clampFrame(index);
    if (next === current) return;
    current = next;
    onFrame(next);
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
    writeTimer = clearTimer(writeTimer);
  };
  const stopBlinking = () => {
    blinkTimer = clearTimer(blinkTimer);
    blinkRestoreTimer = clearTimer(blinkRestoreTimer);
  };
  const stopPageGesture = () => {
    const resumeWriting = resumeWritingAfterPage;
    pageGestureTimer = clearTimer(pageGestureTimer);
    pageTimer = clearTimer(pageTimer);
    resumeWritingAfterPage = false;
    onPage(false);
    return resumeWriting;
  };

  function scheduleWritingFrame() {
    if (destroyed || reducedMotion || state !== 'writing' || loopFrames.length < 2) return;
    writeTimer = setTimeout(() => {
      writeTimer = null;
      if (destroyed || state !== 'writing') return;
      writingIndex = (writingIndex + 1) % loopFrames.length;
      show(loopFrames[writingIndex]);
      scheduleWritingFrame();
    }, frameInterval);
  }

  function startWritingLoop() {
    stopWriting();
    if (!loopFrames.length) return;
    writingIndex = 0;
    show(loopFrames[writingIndex]);
    scheduleWritingFrame();
  }

  function startWritingSequence() {
    stopWriting();
    if (!startFrames.length) {
      startWritingLoop();
      return;
    }
    if (reducedMotion) {
      show(startFrames[0]);
      return;
    }
    let pickupIndex = 0;
    const playPickupFrame = () => {
      if (destroyed || state !== 'writing') return;
      if (pickupIndex >= startFrames.length) {
        startWritingLoop();
        return;
      }
      show(startFrames[pickupIndex]);
      pickupIndex += 1;
      writeTimer = setTimeout(playPickupFrame, frameInterval);
    };
    playPickupFrame();
  }

  function scheduleIdleBlink() {
    if (destroyed || reducedMotion || state !== 'idle' || blinkingFrame === restingFrame) return;
    blinkTimer = setTimeout(() => {
      blinkTimer = null;
      if (destroyed || state !== 'idle') return;
      show(blinkingFrame);
      blinkRestoreTimer = setTimeout(() => {
        blinkRestoreTimer = null;
        if (!destroyed && state === 'idle') show(restingFrame);
        scheduleIdleBlink();
      }, BLINK_DURATION_MS);
    }, IDLE_BLINK_INTERVAL_MS);
  }

  function enterIdle() {
    if (destroyed || state === 'fetching' || state === 'sleeping') return;
    idleTimer = null;
    stopWriting();
    setState('idle');
    show(restingFrame);
    stopBlinking();
    scheduleIdleBlink();
    // Keep the 24-second deadline measured from the last input, not from this transition.
  }

  function enterSleep() {
    if (destroyed || state === 'fetching') return;
    sleepTimer = null;
    idleTimer = clearTimer(idleTimer);
    stopWriting();
    stopBlinking();
    setState('sleeping');
    show(sleepingFrame);
  }

  function armActivityTimers() {
    idleTimer = clearTimer(idleTimer);
    sleepTimer = clearTimer(sleepTimer);
    idleTimer = setTimeout(enterIdle, Math.max(180, idleAfterMs));
    sleepTimer = setTimeout(enterSleep, Math.max(1_000, sleepAfterMs));
  }

  function pressKey({ repeat = false } = {}) {
    if (destroyed) return false;

    let resumeWriting = false;
    if (state === 'fetching') resumeWriting = stopPageGesture();

    if (repeat && state === 'writing') {
      armActivityTimers();
      return true;
    }

    if (state !== 'writing') {
      stopWriting();
      stopBlinking();
      setState('writing');
      if (resumeWriting) startWritingLoop();
      else startWritingSequence();
    }

    armActivityTimers();
    return true;
  }

  function newPage() {
    if (destroyed) return;
    const resumeWriting = state === 'writing'
      || (state === 'fetching' && resumeWritingAfterPage);
    const wasSleeping = state === 'sleeping';

    idleTimer = clearTimer(idleTimer);
    sleepTimer = clearTimer(sleepTimer);
    stopWriting();
    stopBlinking();
    pageGestureTimer = clearTimer(pageGestureTimer);
    pageTimer = clearTimer(pageTimer);
    resumeWritingAfterPage = resumeWriting;
    setState('fetching');
    onPage(true);

    let gestureIndex = 0;
    const playGestureFrame = () => {
      if (destroyed || state !== 'fetching' || gestureIndex >= PAGE_GESTURE.length) return;
      show(Math.min(frameCount - 1, PAGE_GESTURE[gestureIndex]));
      gestureIndex += 1;
      pageGestureTimer = setTimeout(playGestureFrame, PAGE_FRAME_MS);
    };
    if (reducedMotion) show(Math.min(frameCount - 1, PAGE_GESTURE[PAGE_GESTURE.length - 1]));
    else playGestureFrame();

    pageTimer = setTimeout(() => {
      pageTimer = null;
      pageGestureTimer = clearTimer(pageGestureTimer);
      if (destroyed || state !== 'fetching') return;
      onPage(false);
      resumeWritingAfterPage = false;

      if (resumeWriting) {
        setState('writing');
        startWritingLoop();
        armActivityTimers();
      } else if (wasSleeping) {
        setState('sleeping');
        show(sleepingFrame);
      } else {
        setState('idle');
        show(restingFrame);
        scheduleIdleBlink();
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

  onFrame(current);
  scheduleIdleBlink();
  sleepTimer = setTimeout(enterSleep, Math.max(1_000, sleepAfterMs));

  return {
    pressKey,
    pulse: pressKey,
    newPage,
    destroy,
    get frame() { return current; },
    get state() { return state; },
    get writing() { return state === 'writing'; }
  };
}
