import React, { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { createScribePlayer } from './littleScribePlayer.js';
import { findScribeCat } from './littleScribeCats.js';

/**
 * The Little Scribe keeps her original artwork, but now lives inside a compact illustrated
 * study. Her original nine-frame sequence plays only while the manuscript is actively edited.
 */
const LittleScribe = forwardRef(function LittleScribe({ enabled = true, catId }, ref) {
  const cat = useMemo(() => findScribeCat(catId), [catId]);
  // Used by both the sprite setup effect and JSX, so it must live in component scope.
  const idlePosition = cat.frames > 1 ? (cat.idleFrame / (cat.frames - 1)) * 100 : 0;
  const [state, setState] = useState('idle');
  const [pageArriving, setPageArriving] = useState(false);
  const [paperReady, setPaperReady] = useState(true);
  const [paperToken, setPaperToken] = useState(0);
  const spriteRef = useRef(null);
  const playerRef = useRef(null);

  const showFrame = index => {
    const node = spriteRef.current;
    if (!node) return;
    const position = cat.frames > 1 ? (index / (cat.frames - 1)) * 100 : 0;
    node.style.backgroundPosition = `${position}% 0`;
  };

  useEffect(() => {
    if (!enabled) {
      playerRef.current = null;
      setState('idle');
      setPageArriving(false);
      setPaperReady(true);
      return undefined;
    }

    setState('idle');
    setPageArriving(false);
    setPaperReady(true);

    const preload = new Image();
    preload.src = cat.url;
    const sprite = spriteRef.current;
    if (sprite) {
      sprite.style.backgroundImage = `url(${cat.url})`;
      sprite.style.backgroundSize = `${cat.frames * 100}% 100%`;
      sprite.style.backgroundPosition = `${idlePosition}% 0`;
      sprite.style.backgroundRepeat = 'no-repeat';
    }

    const reducedMotion = typeof window !== 'undefined'
      && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const player = createScribePlayer({
      frames: cat.frames,
      frameMs: cat.frameMs,
      idleFrame: cat.idleFrame,
      blinkFrame: cat.blinkFrame,
      sleepFrame: cat.sleepFrame,
      pickupFrames: cat.pickupFrames,
      writingFrames: cat.writingFrames,
      reducedMotion,
      onFrame: showFrame,
      onState: setState,
      onPage: active => {
        if (active) {
          setPaperReady(false);
          setPaperToken(token => token + 1);
          setPageArriving(true);
        } else {
          setPageArriving(false);
          setPaperReady(true);
        }
      }
    });
    playerRef.current = player;

    return () => {
      player.destroy();
      playerRef.current = null;
    };
  }, [cat, enabled]);

  useImperativeHandle(ref, () => ({
    pressKey: options => playerRef.current?.pressKey(options),
    pulse: options => playerRef.current?.pulse(options),
    newPage: () => playerRef.current?.newPage()
  }), []);

  if (!enabled) return null;

  return (
    <aside
      className={[
        'little-scribe',
        `is-${state}`,
        pageArriving ? 'is-page-arriving' : '',
        paperReady ? 'has-paper' : ''
      ].filter(Boolean).join(' ')}
      aria-hidden="true"
      data-cat={cat.id}
      data-state={state}
    >
      <div className="little-scribe-room">
        <div className="little-scribe-room-wall" />
        <div className="little-scribe-shelf">
          <i /><i /><i /><i />
        </div>
        <div className="little-scribe-painting">
          <svg viewBox="0 0 40 56" role="presentation" focusable="false">
            <rect width="40" height="56" fill="#43533d" />
            <path d="M0 39 C8 30 12 35 19 29 C27 22 32 28 40 20 V56 H0Z" fill="#78805a" />
            <path d="M0 49 C9 42 13 47 20 40 C28 35 33 42 40 35 V56 H0Z" fill="#a28d60" />
            <path d="M5 56 C7 43 7 31 12 29 C15 26 25 26 29 30 C34 35 35 45 37 56Z" fill="#76513d" />
            <path d="M8 19 L10 5 L19 13 L22 13 L31 5 L33 20 C31 26 27 31 20 32 C13 31 9 26 8 19Z" fill="#d9b98a" stroke="#75543a" strokeWidth="1.2" />
            <path d="M10 15 L11 7 L18 14Z M22 14 L30 7 L31 16Z" fill="#a97862" />
            <ellipse cx="20" cy="23" rx="11.5" ry="10.5" fill="#efd8b5" />
            <path d="M12 21 Q15 18 18 21 M22 21 Q25 18 28 21" fill="none" stroke="#574435" strokeWidth="1.15" strokeLinecap="round" />
            <ellipse cx="15.5" cy="22" rx="1.2" ry="1.7" fill="#332b24" />
            <ellipse cx="24.5" cy="22" rx="1.2" ry="1.7" fill="#332b24" />
            <path d="M18 27 Q20 25 22 27 Q20 30 18 27Z" fill="#a96e65" />
            <path d="M20 29 Q17 32 14 29 M20 29 Q23 32 26 29" fill="none" stroke="#80584c" strokeWidth=".8" strokeLinecap="round" />
            <path d="M11 33 C14 31 17 31 20 34 C23 31 27 31 30 33 L33 48 C27 53 13 53 7 48Z" fill="#a27a45" />
            <ellipse cx="15" cy="39" rx="5.2" ry="3.7" fill="#efd8b5" />
            <ellipse cx="25" cy="39" rx="5.2" ry="3.7" fill="#efd8b5" />
            <path d="M8 47 Q20 52 32 47" fill="none" stroke="#d7b77d" strokeWidth="1" />
          </svg>
          <span>M. FELIS</span>
        </div>
        <div className="little-scribe-fireplace">
          <span className="little-scribe-flame large" />
          <span className="little-scribe-flame small" />
          <span className="little-scribe-hearth" />
        </div>
        <div className="little-scribe-room-floor" />
        <div className="little-scribe-figure" style={{ aspectRatio: `${cat.width} / ${cat.height}` }}>
          <div
            ref={spriteRef}
            className="little-scribe-sprite"
            style={{
              backgroundImage: `url(${cat.url})`,
              backgroundSize: `${cat.frames * 100}% 100%`,
              backgroundPosition: `${idlePosition}% 0`,
              backgroundRepeat: 'no-repeat'
            }}
          />
          <span className="little-scribe-paper" key={paperToken}>
            <i /><i /><i />
          </span>
        </div>
      </div>
    </aside>
  );
});

export default LittleScribe;
