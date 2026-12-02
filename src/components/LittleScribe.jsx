import React, { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { createScribePlayer } from './littleScribePlayer.js';
import { findScribeCat } from './littleScribeCats.js';

/**
 * A compact companion in the unused upper-right of the writing room. Its sprite loop runs
 * continuously while the writer is entering text, eases into blinking idle, and eventually sleeps.
 * Page-count changes briefly animate a fresh sheet arriving on its desk.
 */
const LittleScribe = forwardRef(function LittleScribe({ enabled = true, catId }, ref) {
  const cat = useMemo(() => findScribeCat(catId), [catId]);
  const [state, setState] = useState('rest');
  const [pageArriving, setPageArriving] = useState(false);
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
      setState('rest');
      setPageArriving(false);
      return undefined;
    }

    // Decode the sheet ahead of the first keystroke to avoid a blank first frame.
    const preload = new Image();
    preload.src = cat.url;
    const reducedMotion = typeof window !== 'undefined'
      && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const player = createScribePlayer({
      frames: cat.frames,
      frameMs: cat.frameMs,
      reducedMotion,
      onFrame: showFrame,
      onState: setState,
      onPage: setPageArriving
    });
    playerRef.current = player;
    showFrame(0);

    return () => {
      player.destroy();
      playerRef.current = null;
      setState('rest');
      setPageArriving(false);
    };
  }, [cat, enabled]);

  useImperativeHandle(ref, () => ({
    pulse: () => playerRef.current?.pulse(),
    newPage: () => playerRef.current?.newPage()
  }), []);

  if (!enabled) return null;

  return (
    <aside
      className={[
        'little-scribe',
        `is-${state}`,
        pageArriving ? 'is-page-arriving' : ''
      ].filter(Boolean).join(' ')}
      aria-hidden="true"
      data-cat={cat.id}
      data-state={state}
    >
      <div
        ref={spriteRef}
        className="little-scribe-sprite"
        style={{
          backgroundImage: `url(${cat.url})`,
          backgroundSize: `${cat.frames * 100}% 100%`,
          aspectRatio: `${cat.width} / ${cat.height}`
        }}
      />
      <span className="little-scribe-paper"><i /><i /><i /></span>
    </aside>
  );
});

export default LittleScribe;
