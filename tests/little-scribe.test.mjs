import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const read = path => readFile(new URL(path, root), 'utf8');

test('Little Scribe is an original SVG cat that reacts to the writer’s own edits only', async () => {
  const [scribe, editor] = await Promise.all([
    read('src/components/LittleScribe.jsx'),
    read('src/components/ManuscriptEditor.jsx')
  ]);
  assert.ok(scribe.includes('forwardRef'));
  assert.ok(scribe.includes('useImperativeHandle(ref, () => ({ pulse }), [pulse])'));
  assert.ok(scribe.includes('aria-hidden="true"'), 'The decorative cat is hidden from assistive tech');
  // Typing moves the cat; layout syncs (addToHistory false) must not.
  assert.ok(editor.includes("transaction?.docChanged && transaction.getMeta('addToHistory') !== false"));
  assert.ok(editor.includes('<LittleScribe ref={scribeRef} enabled={littleScribeOn} />'));
  assert.ok(editor.includes("preferences.littleScribe !== false"));
  assert.ok(editor.includes("changeLayout({ littleScribe: !littleScribeOn })"), 'The View menu can put the cat to sleep');
});

test('Little Scribe motion is CSS-only, tied to the writing state, and respects reduced motion', async () => {
  const css = await read('src/styles-polish.css');
  assert.ok(css.includes('.little-scribe.is-writing .scribe-quill-hand.tap-a'));
  assert.ok(css.includes('.little-scribe.is-writing .scribe-quill-hand.tap-b'));
  assert.ok(css.includes('@media (prefers-reduced-motion: reduce)'));
  assert.ok(css.includes('@media (max-width: 1380px) { .little-scribe { display: none; } }'));
});

test('Settings saves send only what changed, so a stale copy cannot revert the theme', async () => {
  const app = await read('src/App.jsx');
  assert.ok(app.includes('window.herald.savePreferences(updates)'));
  assert.equal(app.includes('savePreferences({ ...preferences'), false,
    'No save call should spread the whole, possibly stale, preferences object');
});

test('The sidebar shows the real Herald crest large, uncropped and unframed', async () => {
  const [app, css] = await Promise.all([read('src/App.jsx'), read('src/styles-polish.css')]);
  assert.ok(app.includes('<img src={heraldLogoUrl} alt="My Herald" />'), 'The bundled crest is used, not a substitute mark');
  assert.ok(css.includes('.brand-mark.brand-herald-mark') && css.includes('border: 0 !important'));
  assert.ok(css.includes('object-fit: contain !important'), 'The crest is never cropped');
  assert.ok(css.includes('mask-image: radial-gradient(circle closest-side'), 'The crest melts into the sidebar instead of sitting in a square');
});
