import React, { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { createScribePlayer } from './littleScribePlayer.js';
import { findScribeCat } from './littleScribeCats.js';

/**
 * The Little Scribe: a chubby cat at its desk in the empty right margin of the Scriptorium.
 * It rests until you write. Each keystroke wakes it and it scribbles with its quill; a moment
 * after you stop it settles back into its resting pose.
 *
 * The parent calls ref.current.pulse() from the editor's update handler, so typing never
 * re-renders the editor, and the frames are stepped straight on the DOM node, not through
 * React state.
 */
const LittleScribe = forwardRef(function LittleScribe({ enabled = true, catId }, ref) {
  const cat = useMemo(() => findScribeCat(catId), [catId]);
  const [writing, setWriting] = useState(false);
  const spriteRef = useRef(null);
  const playerRef = useRef(null);

  const showFrame = index => {
    const node = spriteRef.current;
    if (!node) return;
    const position = cat.frames > 1 ? (index / (cat.frames - 1)) * 100 : 0;
    node.style.backgroundPosition = `${position}% 0`;
  };

  useEffect(() => {
    // Decode the sprite sheet ahead of time so the first keystroke never flashes an empty frame.
    const preload = new Image();
    preload.src = cat.url;
    const reducedMotion = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const player = createScribePlayer({
      frames: cat.frames,
      frameMs: cat.frameMs,
      reducedMotion,
      onFrame: showFrame,
      onWriting: setWriting
    });
    playerRef.current = player;
    showFrame(0);
    return () => { player.destroy(); playerRef.current = null; setWriting(false); };
  }, [cat, enabled]);

  useImperativeHandle(ref, () => ({ pulse: () => playerRef.current?.pulse() }), []);

  if (!enabled) return null;

  return (
    <aside className={`little-scribe ${writing ? 'is-writing' : ''}`} aria-hidden="true" data-cat={cat.id}>
      <div
        ref={spriteRef}
        className="little-scribe-sprite"
        style={{
          backgroundImage: `url(${cat.url})`,
          backgroundSize: `${cat.frames * 100}% 100%`,
          aspectRatio: `${cat.width} / ${cat.height}`
        }}
      />
    </aside>
  );
});

export default LittleScribe;
