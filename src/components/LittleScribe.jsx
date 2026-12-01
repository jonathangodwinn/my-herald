import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';

// How many scribbles fit on the tiny sheet before it is turned over.
const SHEET_LIMIT = 9;
// After this much quiet, the cat stops writing and rests its quill.
const REST_AFTER_MS = 900;

function makeScribble(index) {
  // Each keystroke adds one short wobbling stroke on one of the sheet's ruled lines.
  const line = 6 + (index % 5) * 6.5;
  const startX = 8 + Math.random() * 10;
  const length = 16 + Math.random() * 30;
  const wobble = 1.5 + Math.random() * 2.5;
  const midX = startX + length / 2;
  const endX = startX + length;
  return {
    id: `${Date.now()}-${index}-${Math.random().toString(36).slice(2, 7)}`,
    d: `M${startX.toFixed(1)} ${line.toFixed(1)} Q${midX.toFixed(1)} ${(line - wobble).toFixed(1)} ${endX.toFixed(1)} ${line.toFixed(1)}`,
    hand: index % 2 === 0 ? 'a' : 'b'
  };
}

/**
 * The Little Scribe: a chubby cat at a desk in the empty right margin of the
 * Scriptorium. It only moves when the writer types. Each keystroke taps the quill
 * and adds a scribble to a tiny sheet; when the sheet fills, it turns over.
 *
 * The parent calls ref.current.pulse() from the editor's update handler, so typing
 * never re-renders the editor itself.
 */
const LittleScribe = forwardRef(function LittleScribe({ enabled = true }, ref) {
  const [scribbles, setScribbles] = useState([]);
  const [writing, setWriting] = useState(false);
  const [tapSide, setTapSide] = useState('a');
  const [turning, setTurning] = useState(false);
  const restTimer = useRef(null);
  const turnTimer = useRef(null);
  const countRef = useRef(0);
  const sheetRef = useRef([]);

  const pulse = useCallback(() => {
    countRef.current += 1;
    const count = countRef.current;
    const sheetIsFull = sheetRef.current.length >= SHEET_LIMIT;
    const next = sheetIsFull
      ? [makeScribble(count)]
      : [...sheetRef.current, makeScribble(count)];
    sheetRef.current = next;
    setScribbles(next);
    setTapSide(count % 2 === 0 ? 'a' : 'b');
    setWriting(true);
    if (sheetIsFull) {
      // The sheet turns over; the fresh sheet starts with this scribble.
      setTurning(true);
      if (turnTimer.current) clearTimeout(turnTimer.current);
      turnTimer.current = setTimeout(() => setTurning(false), 480);
    }
    if (restTimer.current) clearTimeout(restTimer.current);
    restTimer.current = setTimeout(() => setWriting(false), REST_AFTER_MS);
  }, []);

  useImperativeHandle(ref, () => ({ pulse }), [pulse]);

  useEffect(() => () => {
    if (restTimer.current) clearTimeout(restTimer.current);
    if (turnTimer.current) clearTimeout(turnTimer.current);
  }, []);

  if (!enabled) return null;

  return (
    <aside
      className={`little-scribe ${writing ? 'is-writing' : ''}`}
      aria-hidden="true"
    >
      <svg className="little-scribe-svg" viewBox="0 0 200 178" xmlns="http://www.w3.org/2000/svg">
        {/* Tail curling behind the cloak */}
        <path className="scribe-tail" d="M148 132 C184 130 186 96 166 90 C176 104 170 122 146 124 Z" />

        {/* Body, round and chubby */}
        <ellipse className="scribe-body" cx="100" cy="112" rx="58" ry="46" />
        <path className="scribe-cloak" d="M46 116 C52 84 78 74 100 74 C122 74 148 84 154 116 C146 122 132 126 100 126 C68 126 54 122 46 116 Z" />
        <circle className="scribe-clasp" cx="100" cy="92" r="5.5" />
        <path className="scribe-clasp-star" d="M100 88.5 L101 91 L103.5 91.2 L101.6 92.6 L102.3 95 L100 93.6 L97.7 95 L98.4 92.6 L96.5 91.2 L99 91 Z" />

        {/* Head */}
        <g className="scribe-head">
          {/* Pointed cat ears, with pink inners */}
          <path className="scribe-ear" d="M56 52 L54 12 Q55 7 60 10 L88 30 Z" />
          <path className="scribe-ear" d="M144 52 L146 12 Q145 7 140 10 L112 30 Z" />
          <path className="scribe-ear-inner" d="M61 46 L60 21 L78 34 Z" />
          <path className="scribe-ear-inner" d="M139 46 L140 21 L122 34 Z" />
          <circle className="scribe-face" cx="100" cy="64" r="42" />
          <path className="scribe-patch" d="M84 30 C94 22 110 22 118 32 C112 38 92 40 84 30 Z" />
          {/* Eyes: bright and focused, so the cat looks at the work */}
          <circle className="scribe-eye" cx="83" cy="66" r="7" />
          <circle className="scribe-eye" cx="117" cy="66" r="7" />
          <circle className="scribe-eye-shine" cx="85.5" cy="63.5" r="2.2" />
          <circle className="scribe-eye-shine" cx="119.5" cy="63.5" r="2.2" />
          <path className="scribe-nose" d="M96.5 77 H103.5 L100 81 Z" />
          <path className="scribe-mouth" d="M100 81 Q95 87 90 84 M100 81 Q105 87 110 84" />
          <circle className="scribe-blush" cx="70" cy="79" r="5.5" />
          <circle className="scribe-blush" cx="130" cy="79" r="5.5" />
          <path className="scribe-whisker" d="M62 72 L44 69 M62 77 L44 80 M138 72 L156 69 M138 77 L156 80" />
        </g>

        {/* Desk */}
        <rect className="scribe-desk" x="14" y="122" width="172" height="14" rx="4" />
        <rect className="scribe-desk-front" x="22" y="136" width="156" height="32" rx="3" />
        <path className="scribe-desk-trim" d="M30 146 H170" />

        {/* Tiny sheet */}
        <g className={`scribe-sheet ${turning ? 'is-turning' : ''}`}>
          <rect className="scribe-sheet-paper" x="62" y="104" width="76" height="20" rx="1.5" />
          <g className="scribe-sheet-lines">
            {scribbles.map(item => (
              <path key={item.id} className={`scribe-scribble hand-${item.hand}`} d={item.d} />
            ))}
          </g>
        </g>

        {/* Paws resting on the desk; the writing hand taps while typing */}
        <ellipse className="scribe-paw scribe-paw-left" cx="78" cy="118" rx="12" ry="8" />
        <g className={`scribe-quill-hand tap-${tapSide}`}>
          <ellipse className="scribe-paw scribe-paw-right" cx="124" cy="118" rx="12" ry="8" />
          <path className="scribe-quill" d="M128 110 L150 70 M150 70 C158 58 166 46 168 36 C160 46 152 56 146 66 Z" />
        </g>
      </svg>
    </aside>
  );
});

export default LittleScribe;
