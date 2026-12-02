// Little Scribe animation director. The original sprite sheets are complete frame sequences,
// not one pose per key. The sequence runs only while manuscript input is active, then stops cleanly.
export const IDLE_AFTER_MS = 560;
export const SLEEP_AFTER_MS = 24_000;
export const PAGE_ANIMATION_MS = 920;
export const IDLE_BLINK_INTERVAL_MS = 4_200;
export const BLINK_DURATION_MS = 180;

const PAGE_FRAME_MS = 92;
const PAGE_GESTURE = [6, 7, 8, 7, 6, 5, 4, 3];

export function isScribeKeyInput(event) {
  if (!event || event.isComposing || event.repeat || event.ctrlKey || event.metaKey || event.altKey) {
    return false;
  }
  const key = String(event.key || '');
  return key.length === 1 || key === 'Enter' || key === 'Backspace' || key === 'Delete';
}

export function createScribePlayer({
  frames,
  frameMs = 120,
  idleFrame = 0,
  blinkFrame = 1,
  sleepFrame = 1,
  onFrame = () => {},
  onState = () => {},
  onPage = () => {},
  reducedMotion = false,
  idleAfterMs = IDLE_AFTER_MS,
  sleepAfterMs = SLEEP_AFTER_MS,
  pageAnimationMs = PAGE_ANIMATION_MS
}) {
  const frameCount = Math.max(1, Math.floor(Number(frames) || 1));
  const restingFrame = Math.max(0, Math.min(frameCount - 1, Math.floor(Number(idleFrame) || 0)));
  const sleepingFrame = Math.max(0, Math.min(frameCount - 1, Math.floor(Number(sleepFrame) || 0)));
  const blinkingFrame = Math.max(0, Math.min(frameCount - 1, Math.floor(Number(blinkFrame) || 0)));
  const frameInterval = Math.max(55, Math.min(300, Math.floor(Number(frameMs) || 120)));

  let current = restingFrame;
  let writingFrame = restingFrame;
  let state = 'idle';
  let writeTimer = null;
  let idleTimer = null;
  let sleepTimer = null;
  let blinkTimer = null;
  let blinkRestoreTimer = null;
  let pageGestureTimer = null;
  let pageTimer = null;
  let destroyed = false;

  const show = index => {
    const next = Math.max(0, Math.min(frameCount - 1, Math.floor(index)));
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
    pageGestureTimer = clearTimer(pageGestureTimer);
    pageTimer = clearTimer(pageTimer);
    onPage(false);
  };

  const scheduleSleep = () => {
    sleepTimer = setTimeout(enterSleep, Math.max(1_000, sleepAfterMs));
  };
  const scheduleIdleBlink = () => {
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
  };

  function advanceWritingFrame() {
    if (frameCount <= 1) {
      show(0);
      return;
    }
    writingFrame = (writingFrame + 1) % frameCount;
    show(writingFrame);
  }

  function scheduleWritingFrame() {
    if (destroyed || reducedMotion || state !== 'writing') return;
    writeTimer = setTimeout(() => {
      writeTimer = null;
      if (destroyed || state !== 'writing') return;
      advanceWritingFrame();
      scheduleWritingFrame();
    }, frameInterval);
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

  function enterIdle() {
    if (destroyed || state === 'fetching') return;
    idleTimer = null;
    stopWriting();
    setState('idle');
    show(restingFrame);
    stopBlinking();
    scheduleIdleBlink();
    scheduleSleep();
  }

  function pressKey() {
    if (destroyed) return false;

    // Real editor input always interrupts a page gesture before it can change the pose again.
    if (state === 'fetching') stopPageGesture();

    idleTimer = clearTimer(idleTimer);
    sleepTimer = clearTimer(sleepTimer);
    stopBlinking();

    if (state !== 'writing') {
      stopWriting();
      writingFrame = restingFrame;
      setState('writing');
      advanceWritingFrame();
      scheduleWritingFrame();
    } else if (reducedMotion) {
      // Under reduced motion, keep one clear visual response per real key edge.
      advanceWritingFrame();
    }

    idleTimer = setTimeout(enterIdle, Math.max(180, idleAfterMs));
    return true;
  }

  function newPage() {
    if (destroyed) return;
    const resumeWriting = state === 'writing';

    idleTimer = clearTimer(idleTimer);
    sleepTimer = clearTimer(sleepTimer);
    stopWriting();
    stopBlinking();
    pageGestureTimer = clearTimer(pageGestureTimer);
    pageTimer = clearTimer(pageTimer);
    setState('fetching');
    onPage(true);

    let gestureIndex = 0;
    const playGesture = () => {
      if (destroyed || state !== 'fetching' || gestureIndex >= PAGE_GESTURE.length) return;
      show(Math.min(frameCount - 1, PAGE_GESTURE[gestureIndex++]));
      pageGestureTimer = setTimeout(playGesture, PAGE_FRAME_MS);
    };
    if (reducedMotion) {
      show(Math.min(frameCount - 1, PAGE_GESTURE[PAGE_GESTURE.length - 1]));
    } else {
      playGesture();
    }

    pageTimer = setTimeout(() => {
      pageTimer = null;
      pageGestureTimer = clearTimer(pageGestureTimer);
      if (destroyed || state !== 'fetching') return;
      onPage(false);
      if (resumeWriting) {
        setState('writing');
        writingFrame = current;
        scheduleWritingFrame();
        idleTimer = setTimeout(enterIdle, Math.max(180, idleAfterMs));
      } else {
        setState('idle');
        show(restingFrame);
        scheduleIdleBlink();
        scheduleSleep();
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

  // Set the cat's correct awake frame immediately, then give idle its own quiet blink.
  onFrame(current);
  scheduleIdleBlink();
  scheduleSleep();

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
