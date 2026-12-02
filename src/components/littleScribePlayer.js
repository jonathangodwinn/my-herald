// The Little Scribe's animation logic, kept free of React so it can be tested on its own.
//
// Rules the writer sees:
//  - Resting: the cat holds frame 0 and nothing runs at all (no timers, no repaints).
//  - Typing: each keystroke calls pulse(). The cat steps through its writing loop
//    (frames 1..N-1) for as long as keys keep arriving.
//  - A short quiet moment later it returns to its resting pose and stops completely.
//  - With reduced motion it never animates: it holds a single writing pose while you type.

export const REST_AFTER_MS = 900;

export function createScribePlayer({ frames, frameMs, onFrame, onWriting = () => {}, reducedMotion = false, restAfterMs = REST_AFTER_MS }) {
  let current = 0;
  let ticker = null;
  let restTimer = null;
  let writing = false;

  const show = index => {
    current = index;
    onFrame(index);
  };
  const stopTicker = () => {
    if (ticker !== null) { clearInterval(ticker); ticker = null; }
  };
  const settle = () => {
    restTimer = null;
    stopTicker();
    writing = false;
    show(0);
    onWriting(false);
  };

  function pulse() {
    if (!writing) {
      writing = true;
      onWriting(true);
      if (reducedMotion) {
        show(Math.min(frames - 1, Math.floor(frames / 2)));
      } else {
        show(1);
        ticker = setInterval(() => show(current >= frames - 1 ? 1 : current + 1), frameMs);
      }
    }
    if (restTimer !== null) clearTimeout(restTimer);
    restTimer = setTimeout(settle, restAfterMs);
  }

  function destroy() {
    if (restTimer !== null) { clearTimeout(restTimer); restTimer = null; }
    stopTicker();
    writing = false;
  }

  return { pulse, destroy, get frame() { return current; }, get writing() { return writing; } };
}
