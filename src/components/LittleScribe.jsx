import React, { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { createScribePlayer } from './littleScribePlayer.js';
import { findScribeCat } from './littleScribeCats.js';

/**
 * One sprite, one displayed frame. The original kitten artwork remains untouched.
 * Each editor key-down selects the next original writing pose directly. There is no
 * second sprite layer and no opacity cross-fade, so frames cannot ghost over one another.
 */
const LittleScribe = forwardRef(function LittleScribe({ enabled = true, catId }, ref) {
  const cat = useMemo(() => findScribeCat(catId), [catId]);
  const [state, setState] = useState('rest');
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
      setState('rest');
      setPageArriving(false);
      setPaperReady(true);
      return undefined;
    }

    setState('rest');
    setPageArriving(false);
    setPaperReady(true);

    const preload = new Image();
    preload.src = cat.url;
    const sprite = spriteRef.current;
    if (sprite) {
      sprite.style.backgroundImage = `url(${cat.url})`;
      sprite.style.backgroundSize = `${cat.frames * 100}% 100%`;
      sprite.style.backgroundPosition = '0 0';
      sprite.style.backgroundRepeat = 'no-repeat';
    }

    const reducedMotion = typeof window !== 'undefined'
      && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const player = createScribePlayer({
      frames: cat.frames,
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
    pressKey: () => playerRef.current?.pressKey(),
    pulse: () => playerRef.current?.pulse(),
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
      <div className="little-scribe-figure" style={{ aspectRatio: `${cat.width} / ${cat.height}` }}>
        <div
          ref={spriteRef}
          className="little-scribe-sprite"
          style={{
            backgroundImage: `url(${cat.url})`,
            backgroundSize: `${cat.frames * 100}% 100%`,
            backgroundPosition: '0 0',
            backgroundRepeat: 'no-repeat'
          }}
        />
        <span className="little-scribe-paper" key={paperToken}>
          <i /><i /><i />
        </span>
      </div>
    </aside>
  );
});

export default LittleScribe;
