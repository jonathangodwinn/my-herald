// Little Scribe animation state machine. Kept separate from React for deterministic tests.
//
// Writing is a continuous loop while keystrokes keep arriving. A short silence lets the cat
// settle into an idle blink; a much longer silence lets it fall asleep. A new folio wakes it and
// briefly animates a fresh sheet onto its desk.

export const IDLE_AFTER_MS = 1_800;
export const SLEEP_AFTER_MS = 45_000;
export const PAGE_ANIMATION_MS = 1_050;
export const IDLE_BLINK_MS = 4_200;

export function createScribePlayer({
  frames,
  frameMs,
  onFrame,
  onState = () => {},
  onPage = () => {},
  reducedMotion = false,
  idleAfterMs = IDLE_AFTER_MS,
  sleepAfterMs = SLEEP_AFTER_MS,
  pageAnimationMs = PAGE_ANIMATION_MS
}) {
  const frameCount = Math.max(1, Math.floor(Number(frames) || 1));
  const intervalMs = Math.max(50, Math.floor(Number(frameMs) || 150));
  let current = 0;
  let state = 'rest';
  let writingTimer = null;
  let idleBlinkTimer = null;
  let blinkReleaseTimer = null;
  let idleTimer = null;
  let sleepTimer = null;
  let pageTimer = null;
  let destroyed = false;

  const show = index => {
    current = Math.max(0, Math.min(frameCount - 1, Math.floor(index)));
    onFrame?.(current);
  };
  const setState = next => {
    if (state === next) return;
    state = next;
    onState?.(next);
  };
  const clearTimer = timer => {
    if (timer !== null) clearTimeout(timer);
    return null;
  };
  const stopWriting = () => {
    if (writingTimer !== null) clearInterval(writingTimer);
    writingTimer = null;
  };
  const stopIdleBlink = () => {
    if (idleBlinkTimer !== null) clearInterval(idleBlinkTimer);
    if (blinkReleaseTimer !== null) clearTimeout(blinkReleaseTimer);
    idleBlinkTimer = null;
    blinkReleaseTimer = null;
  };

  const enterSleep = () => {
    if (destroyed) return;
    sleepTimer = null;
    stopIdleBlink();
    setState('sleeping');
    // Frame 1 is the companion's closed-eye resting pose.
    show(frameCount > 1 ? 1 : 0);
  };

  const enterIdle = () => {
    if (destroyed) return;
    idleTimer = null;
    stopWriting();
    setState('idle');
    show(0);

    if (!reducedMotion && frameCount > 1) {
      idleBlinkTimer = setInterval(() => {
        if (destroyed || state !== 'idle') return;
        show(1);
        blinkReleaseTimer = clearTimer(blinkReleaseTimer);
        blinkReleaseTimer = setTimeout(() => {
          blinkReleaseTimer = null;
          if (!destroyed && state === 'idle') show(0);
        }, 180);
      }, IDLE_BLINK_MS);
    }
    sleepTimer = setTimeout(enterSleep, Math.max(1_000, sleepAfterMs));
  };

  function pulse() {
    if (destroyed) return;
    idleTimer = clearTimer(idleTimer);
    sleepTimer = clearTimer(sleepTimer);
    stopIdleBlink();

    if (state !== 'writing') {
      stopWriting();
      setState('writing');
      if (reducedMotion) {
        show(frameCount > 2 ? Math.floor(frameCount / 2) : Math.max(0, frameCount - 1));
      } else if (frameCount > 1) {
        show(1);
        writingTimer = setInterval(() => {
          if (destroyed || state !== 'writing') return;
          show(current >= frameCount - 1 ? 1 : current + 1);
        }, intervalMs);
      }
    }

    idleTimer = setTimeout(enterIdle, Math.max(250, idleAfterMs));
  }

  function newPage() {
    if (destroyed) return;
    pulse();
    onPage?.(true);
    pageTimer = clearTimer(pageTimer);
    pageTimer = setTimeout(() => {
      pageTimer = null;
      if (!destroyed) onPage?.(false);
    }, Math.max(250, pageAnimationMs));
  }

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    idleTimer = clearTimer(idleTimer);
    sleepTimer = clearTimer(sleepTimer);
    pageTimer = clearTimer(pageTimer);
    stopWriting();
    stopIdleBlink();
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
