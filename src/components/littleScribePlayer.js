// The Little Scribe is input-driven: one real key edge advances one illustrated writing pose.
// There is deliberately no autonomous writing interval. The only timed animation is the
// separate page-fetch gesture; typing always takes priority over it.
export const IDLE_AFTER_MS = 460;
export const SLEEP_AFTER_MS = 48_000;
export const PAGE_ANIMATION_MS = 920;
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
  onFrame = () => {},
  onState = () => {},
  onPage = () => {},
  reducedMotion = false,
  idleAfterMs = IDLE_AFTER_MS,
  sleepAfterMs = SLEEP_AFTER_MS,
  pageAnimationMs = PAGE_ANIMATION_MS
}) {
  const frameCount = Math.max(1, Math.floor(Number(frames) || 1));
  let current = 0;
  let writingFrame = 0;
  let state = 'rest';
  let idleTimer = null;
  let sleepTimer = null;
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
  const stopPageGesture = () => {
    pageGestureTimer = clearTimer(pageGestureTimer);
    pageTimer = clearTimer(pageTimer);
    onPage(false);
  };
  const enterSleep = () => {
    if (destroyed || state === 'fetching') return;
    sleepTimer = null;
    setState('sleeping');
    show(0);
  };
  const enterIdle = () => {
    if (destroyed || state === 'fetching') return;
    idleTimer = null;
    setState('idle');
    show(0);
    sleepTimer = setTimeout(enterSleep, Math.max(1_000, sleepAfterMs));
  };

  function pressKey() {
    if (destroyed) return false;

    // Real typing interrupts the page gesture immediately. The key must never be
    // hidden beneath a timer that continues changing the sprite after the key arrives.
    if (state === 'fetching') stopPageGesture();

    idleTimer = clearTimer(idleTimer);
    sleepTimer = clearTimer(sleepTimer);

    if (state !== 'writing') {
      writingFrame = 0;
      setState('writing');
    }

    if (frameCount > 1) {
      writingFrame = (writingFrame % (frameCount - 1)) + 1;
      show(reducedMotion ? Math.min(frameCount - 1, 1) : writingFrame);
    } else {
      show(0);
    }

    idleTimer = setTimeout(enterIdle, Math.max(180, idleAfterMs));
    return true;
  }

  function newPage() {
    if (destroyed) return;
    const resumeWriting = state === 'writing';
    idleTimer = clearTimer(idleTimer);
    sleepTimer = clearTimer(sleepTimer);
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
    playGesture();

    pageTimer = setTimeout(() => {
      pageTimer = null;
      pageGestureTimer = clearTimer(pageGestureTimer);
      if (destroyed || state !== 'fetching') return;
      onPage(false);
      if (resumeWriting) {
        setState('writing');
        show(writingFrame);
        idleTimer = setTimeout(enterIdle, Math.max(180, idleAfterMs));
      } else {
        setState('idle');
        show(0);
        sleepTimer = setTimeout(enterSleep, Math.max(1_000, sleepAfterMs));
      }
    }, Math.max(400, pageAnimationMs));
  }

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    idleTimer = clearTimer(idleTimer);
    sleepTimer = clearTimer(sleepTimer);
    pageGestureTimer = clearTimer(pageGestureTimer);
    pageTimer = clearTimer(pageTimer);
  }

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
