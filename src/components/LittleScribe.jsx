import React, { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { createScribePlayer } from './littleScribePlayer.js';
import { findScribeCat } from './littleScribeCats.js';

/**
 * The Little Scribe lives in the ribbon, not on the zoomable manuscript.
 * Its original WebP artwork is preserved. Two sprite layers cross-fade between the
 * supplied poses so the existing drawing feels continuous without redrawing the cat.
 */
const LittleScribe = forwardRef(function LittleScribe({ enabled = true, catId }, ref) {
  const cat = useMemo(() => findScribeCat(catId), [catId]);
  const [state, setState] = useState('rest');
  const [pageArriving, setPageArriving] = useState(false);
  const [paperReady, setPaperReady] = useState(true);
  const [paperToken, setPaperToken] = useState(0);
  const firstLayerRef = useRef(null);
  const secondLayerRef = useRef(null);
  const activeLayerRef = useRef(0);
  const playerRef = useRef(null);

  const showFrame = (index, blendMs = 42) => {
    const layers = [firstLayerRef.current, secondLayerRef.current];
    const currentLayer = activeLayerRef.current;
    const nextLayer = 1 - currentLayer;
    const previousNode = layers[currentLayer];
    const nextNode = layers[nextLayer];
    if (!previousNode || !nextNode) return;

    const position = cat.frames > 1 ? (index / (cat.frames - 1)) * 100 : 0;
    nextNode.style.transition = 'none';
    nextNode.style.backgroundPosition = `${position}% 0`;
    nextNode.style.opacity = '0';

    const reveal = () => {
      if (!nextNode.isConnected || !previousNode.isConnected) return;
      const duration = Math.max(0, Math.min(90, Number(blendMs) || 0));
      nextNode.style.transition = duration ? `opacity ${duration}ms ease-out` : 'none';
      previousNode.style.transition = duration ? `opacity ${duration}ms ease-out` : 'none';
      nextNode.style.opacity = '1';
      previousNode.style.opacity = '0';
      activeLayerRef.current = nextLayer;
    };

    if (blendMs > 0 && typeof requestAnimationFrame === 'function') requestAnimationFrame(reveal);
    else reveal();
  };

  useEffect(() => {
    if (!enabled) {
      playerRef.current = null;
      setState('rest');
      setPageArriving(false);
      setPaperReady(true);
      return undefined;
    }

    const preload = new Image();
    preload.src = cat.url;
    activeLayerRef.current = 0;
    const first = firstLayerRef.current;
    const second = secondLayerRef.current;
    for (const layer of [first, second]) {
      if (!layer) continue;
      layer.style.backgroundImage = `url(${cat.url})`;
      layer.style.backgroundSize = `${cat.frames * 100}% 100%`;
      layer.style.transition = 'none';
      layer.style.backgroundPosition = '0 0';
    }
    if (first) first.style.opacity = '1';
    if (second) second.style.opacity = '0';

    const reducedMotion = typeof window !== 'undefined'
      && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const player = createScribePlayer({
      frames: cat.frames,
      frameMs: cat.frameMs,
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
      setState('rest');
      setPageArriving(false);
      setPaperReady(true);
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
        pageArriving ? 'is-page-arriving' : '',
        paperReady ? 'has-paper' : ''
      ].filter(Boolean).join(' ')}
      aria-hidden="true"
      data-cat={cat.id}
      data-state={state}
    >
      <div className="little-scribe-figure" style={{ aspectRatio: `${cat.width} / ${cat.height}` }}>
        <div ref={firstLayerRef} className="little-scribe-sprite-layer" />
        <div ref={secondLayerRef} className="little-scribe-sprite-layer" />
        <span className="little-scribe-paper" key={paperToken}>
          <i /><i /><i />
        </span>
      </div>
    </aside>
  );
});

export default LittleScribe;
