// Little Scribe animation director.
// Physical keys are tracked from key-down until key-up. The five-second pause starts
// only after the final held key is released, so a held key cannot time out mid-stroke.
export const IDLE_AFTER_MS = 5_000;
export const SLEEP_AFTER_MS = 24_000;
export const PAGE_ANIMATION_MS = 920;
export const IDLE_BLINK_INTERVAL_MS = 4_200;
export const BLINK_DURATION_MS = 180;
// A held key repeats continuously, so a key that has not been heard from for this long has really
// been released and its key-up was lost (focus moved, a shortcut ate it, an input method).
export const STALE_KEY_MS = 1_500;

const PAGE_FRAME_MS = 92;
const PAGE_GESTURE = [6, 7, 8, 7, 6, 5, 4, 3];

export function isScribeKeyInput(event) {
  if (!event || event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return false;
  const key = String(event.key || '');
  return key.length === 1 || key === 'Enter' || key === 'Backspace' || key === 'Delete';
}

function keyIdentity(event) {
  const code = String(event?.code || '');
  if (code && code !== 'Unidentified') return code;
  const key = String(event?.key || '');
  return key && key !== 'Unidentified' ? key : null;
}

export function createScribePlayer({
  frames, frameMs = 120, idleFrame = 0, blinkFrame = 1, sleepFrame = 1,
  pickupFrames = [], writingFrames = [], onFrame = () => {}, onState = () => {},
  onPage = () => {}, reducedMotion = false, idleAfterMs = IDLE_AFTER_MS,
  sleepAfterMs = SLEEP_AFTER_MS, pageAnimationMs = PAGE_ANIMATION_MS, random = Math.random,
  now = () => Date.now(), staleKeyMs = STALE_KEY_MS
}) {
  const frameCount = Math.max(1, Math.floor(Number(frames) || 1));
  const clampFrame = value => Math.max(0, Math.min(frameCount - 1, Math.floor(Number(value) || 0)));
  const restingFrame = clampFrame(idleFrame);
  const sleepingFrame = clampFrame(sleepFrame);
  const blinkingFrame = clampFrame(blinkFrame);
  const frameInterval = Math.max(55, Math.min(300, Math.floor(Number(frameMs) || 120)));
  const uniqueFrames = list => [...new Set((Array.isArray(list) ? list : [])
    .map(clampFrame).filter(value => value !== restingFrame))];
  const startFrames = uniqueFrames(pickupFrames);
  // Keep the remaining poses in their original chronological order. The player moves
  // through adjacent poses, then makes small, varied reversals instead of replaying a
  // short fixed loop or jumping randomly between unrelated drawings.
  const loopFrames = uniqueFrames(writingFrames).filter(value => !startFrames.includes(value));

  let current = restingFrame;
  let state = 'idle';
  let writingIndex = 0;
  let writingDirection = 1;
  let stepsSinceTurn = 0;
  let writeTimer = null;
  let idleTimer = null;
  let sleepTimer = null;
  let blinkTimer = null;
  let blinkRestoreTimer = null;
  let pageGestureTimer = null;
  let pageTimer = null;
  let resumeWritingAfterPage = false;
  let destroyed = false;
  const heldKeys = new Set();
  let lastKeyDownAt = 0;
  let staleTimer = null;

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
  const stopWriting = () => { writeTimer = clearTimer(writeTimer); };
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

  function nextWritingFrame() {
    if (loopFrames.length < 2) return loopFrames[0] ?? restingFrame;
    const lastIndex = loopFrames.length - 1;
    if (writingIndex <= 0) {
      writingDirection = 1;
      stepsSinceTurn = 0;
    } else if (writingIndex >= lastIndex) {
      writingDirection = -1;
      stepsSinceTurn = 0;
    } else if (stepsSinceTurn >= 2 && Number(random()) < 0.24) {
      writingDirection *= -1;
      stepsSinceTurn = 0;
    }
    writingIndex = Math.max(0, Math.min(lastIndex, writingIndex + writingDirection));
    stepsSinceTurn += 1;
    return loopFrames[writingIndex];
  }

  function scheduleWritingFrame() {
    if (destroyed || reducedMotion || state !== 'writing' || loopFrames.length < 2) return;
    writeTimer = setTimeout(() => {
      writeTimer = null;
      if (destroyed || state !== 'writing') return;
      show(nextWritingFrame());
      scheduleWritingFrame();
    }, frameInterval);
  }

  function startWritingLoop(resetSequence = true) {
    stopWriting();
    if (!loopFrames.length) return;
    if (resetSequence) {
      writingIndex = 0;
      writingDirection = 1;
      stepsSinceTurn = 0;
    }
    show(loopFrames[writingIndex]);
    scheduleWritingFrame();
  }

  function startWritingSequence() {
    stopWriting();
    if (!startFrames.length) {
      startWritingLoop(true);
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
        startWritingLoop(true);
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
    if (destroyed || heldKeys.size > 0 || state === 'fetching' || state === 'sleeping') return;
    idleTimer = null;
    stopWriting();
    setState('idle');
    show(restingFrame);
    stopBlinking();
    scheduleIdleBlink();
    // The sleep deadline remains 24 seconds from the final key release.
  }

  function enterSleep() {
    if (destroyed || heldKeys.size > 0 || state === 'fetching') return;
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
    if (heldKeys.size > 0 || state !== 'writing') return;
    idleTimer = setTimeout(enterIdle, Math.max(180, idleAfterMs));
    sleepTimer = setTimeout(enterSleep, Math.max(1_000, sleepAfterMs));
  }

  function beginWriting() {
    let resumeWriting = false;
    if (state === 'fetching') resumeWriting = stopPageGesture();
    idleTimer = clearTimer(idleTimer);
    sleepTimer = clearTimer(sleepTimer);
    if (state !== 'writing') {
      stopWriting();
      stopBlinking();
      setState('writing');
      if (resumeWriting) startWritingLoop(false);
      else startWritingSequence();
    }
  }

  // Watchdog: only runs while a key is considered held. Key repeat refreshes lastKeyDownAt.
  function checkStaleKeys() {
    staleTimer = null;
    if (destroyed || heldKeys.size === 0) return;
    const quietFor = now() - lastKeyDownAt;
    if (quietFor >= staleKeyMs) { releaseAllKeys(); return; }
    staleTimer = setTimeout(checkStaleKeys, staleKeyMs - quietFor);
  }

  function keyDown(event = {}) {
    if (destroyed) return false;
    const identity = keyIdentity(event);
    if (identity) {
      lastKeyDownAt = now();
      if (staleTimer === null) staleTimer = setTimeout(checkStaleKeys, staleKeyMs);
      const alreadyHeld = heldKeys.has(identity);
      heldKeys.add(identity);
      if (alreadyHeld && state === 'writing') return true;
    }
    beginWriting();
    return true;
  }

  function keyUp(event = {}) {
    if (destroyed) return false;
    const identity = keyIdentity(event);
    if (!identity || !heldKeys.delete(identity)) return false;
    if (heldKeys.size === 0) {
      if (state === 'fetching') resumeWritingAfterPage = false;
      else if (state === 'writing') armActivityTimers();
    }
    return true;
  }

  function releaseAllKeys() {
    if (destroyed || heldKeys.size === 0) return false;
    staleTimer = clearTimer(staleTimer);
    heldKeys.clear();
    if (state === 'fetching') resumeWritingAfterPage = false;
    else if (state === 'writing') armActivityTimers();
    return true;
  }

  // Paste/drop behave like a short typing burst; physical keys use keyDown/keyUp.
  function pressKey() {
    if (destroyed) return false;
    beginWriting();
    if (heldKeys.size === 0) armActivityTimers();
    return true;
  }

  function newPage() {
    if (destroyed) return;
    const resumeWriting = state === 'writing' || (state === 'fetching' && resumeWritingAfterPage);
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
      const shouldResumeWriting = resumeWriting && resumeWritingAfterPage;
      resumeWritingAfterPage = false;
      if (shouldResumeWriting) {
        setState('writing');
        startWritingLoop(false);
        if (heldKeys.size === 0) armActivityTimers();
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
    heldKeys.clear();
    staleTimer = clearTimer(staleTimer);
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
    keyDown, keyUp, releaseAllKeys, pressKey, pulse: pressKey, newPage, destroy,
    get frame() { return current; },
    get state() { return state; },
    get writing() { return state === 'writing'; },
    get heldKeyCount() { return heldKeys.size; }
  };
}
