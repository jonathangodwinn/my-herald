// Little Scribe behaviour, kept free of React and of the DOM so it can be tested on its own.
//
// What the writer sees:
//  - As soon as you write she picks up her quill (once) and writes along with you, continuously,
//    for as long as you keep writing. Holding a key down counts as writing.
//  - If you stop for five seconds she puts the quill down and sits, awake.
//  - Twenty-four seconds after your last key she falls asleep. Writing wakes her.
//  - A new page makes her look up pleased, then she carries on as she was.
//
// There is no "key held" bookkeeping to get stuck: every key press (and every repeat of a held key)
// only stores a timestamp, and one lazily-checked timer decides when five quiet seconds have passed.
// Frame changes are handed to a driver, which plays them on the compositor, so they do not depend on
// the editor's main thread being free.
export const IDLE_AFTER_MS = 5_000;
export const SLEEP_AFTER_MS = 24_000;
export const PAGE_ANIMATION_MS = 920;
export const IDLE_BLINK_INTERVAL_MS = 4_200;
export const BLINK_DURATION_MS = 180;
export const PAGE_GESTURE = [6, 7, 8, 7, 6, 5, 4, 3];
export const PAGE_FRAME_MS = 92;

export function isScribeKeyInput(event) {
  if (!event || event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return false;
  const key = String(event.key || '');
  return key.length === 1 || key === 'Enter' || key === 'Backspace' || key === 'Delete';
}

export function createScribePlayer({
  driver,
  frames = 9,
  idleFrame = 0,
  blinkFrame = 1,
  sleepFrame = 1,
  onState = () => {},
  now = () => Date.now(),
  reducedMotion = false,
  idleAfterMs = IDLE_AFTER_MS,
  sleepAfterMs = SLEEP_AFTER_MS,
  pageAnimationMs = PAGE_ANIMATION_MS
}) {
  const clamp = value => Math.max(0, Math.min(frames - 1, Math.floor(Number(value) || 0)));
  const gesture = PAGE_GESTURE.map(clamp);
  let state = 'idle';
  let lastKey = now();
  let restTimer = null;
  let sleepTimer = null;
  let blinkTimer = null;
  let blinkBackTimer = null;
  let pageTimer = null;
  let resumeWriting = false;
  let wasSleeping = false;
  let destroyed = false;

  const setState = next => { if (state !== next) { state = next; onState(next); } };
  const clear = timer => { if (timer !== null) clearTimeout(timer); return null; };
  const stopBlinking = () => { blinkTimer = clear(blinkTimer); blinkBackTimer = clear(blinkBackTimer); };

  function scheduleBlink() {
    if (destroyed || reducedMotion || state !== 'idle' || clamp(blinkFrame) === clamp(idleFrame)) return;
    blinkTimer = setTimeout(() => {
      blinkTimer = null;
      if (destroyed || state !== 'idle') return;
      driver.showFrame(clamp(blinkFrame));
      blinkBackTimer = setTimeout(() => {
        blinkBackTimer = null;
        if (destroyed || state !== 'idle') return;
        driver.showFrame(clamp(idleFrame));
        scheduleBlink();
      }, BLINK_DURATION_MS);
    }, IDLE_BLINK_INTERVAL_MS);
  }

  function scheduleSleep() {
    sleepTimer = clear(sleepTimer);
    sleepTimer = setTimeout(() => {
      sleepTimer = null;
      if (destroyed || state !== 'idle') return;
      stopBlinking();
      setState('sleeping');
      driver.showFrame(clamp(sleepFrame));
    }, Math.max(0, lastKey + sleepAfterMs - now()));
  }

  function enterIdle() {
    setState('idle');
    driver.putPenDown();
    scheduleBlink();
    scheduleSleep();
  }

  // Run at the deadline, not on every key: if the writer typed meanwhile, wait out what is left.
  function checkRest() {
    restTimer = null;
    if (destroyed || state !== 'writing') return;
    const quietFor = now() - lastKey;
    if (quietFor < idleAfterMs) { restTimer = setTimeout(checkRest, idleAfterMs - quietFor); return; }
    enterIdle();
  }

  function pressKey() {
    if (destroyed) return false;
    lastKey = now();
    if (state === 'writing') return true;
    const interrupted = state === 'fetching';
    pageTimer = clear(pageTimer);
    sleepTimer = clear(sleepTimer);
    stopBlinking();
    setState('writing');
    driver.startWriting({ skipPickup: interrupted });
    restTimer = clear(restTimer);
    restTimer = setTimeout(checkRest, idleAfterMs);
    return true;
  }

  function newPage() {
    if (destroyed) return;
    if (state === 'fetching') pageTimer = clear(pageTimer);
    else { resumeWriting = state === 'writing'; wasSleeping = state === 'sleeping'; }
    restTimer = clear(restTimer);
    sleepTimer = clear(sleepTimer);
    stopBlinking();
    setState('fetching');
    driver.playGesture(gesture, PAGE_FRAME_MS);
    pageTimer = setTimeout(() => {
      pageTimer = null;
      if (destroyed || state !== 'fetching') return;
      if (resumeWriting) {
        setState('writing');
        driver.startWriting({ skipPickup: true });
        // No fresh five seconds: if the writer has already stopped, she puts the quill down at once.
        restTimer = setTimeout(checkRest, 0);
      } else if (wasSleeping) {
        setState('sleeping');
        driver.showFrame(clamp(sleepFrame));
      } else {
        setState('idle');
        driver.showFrame(clamp(idleFrame));
        scheduleBlink();
        scheduleSleep();
      }
    }, Math.max(400, pageAnimationMs));
  }

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    restTimer = clear(restTimer);
    sleepTimer = clear(sleepTimer);
    pageTimer = clear(pageTimer);
    stopBlinking();
    driver.destroy();
  }

  driver.showFrame(clamp(idleFrame));
  scheduleBlink();
  scheduleSleep();

  return {
    pressKey,
    pulse: pressKey,
    // Key-down and key-up compatibility: every key-down is just "she is being written with".
    keyDown: pressKey,
    keyUp: () => false,
    releaseAllKeys: () => false,
    newPage,
    destroy,
    get state() { return state; },
    get writing() { return state === 'writing'; }
  };
}
