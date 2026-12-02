import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const read = path => readFile(new URL(path, root), 'utf8');

// The player is plain JavaScript with no imports, so it is loaded from source and run for real.
const playerSource = await read('src/components/littleScribePlayer.js');
const { createScribePlayer, REST_AFTER_MS } = await import(
  'data:text/javascript;base64,' + Buffer.from(playerSource).toString('base64')
);

function makePlayer(t, options = {}) {
  t.mock.timers.enable({ apis: ['setInterval', 'setTimeout'] });
  const shown = [];
  const writingStates = [];
  const player = createScribePlayer({
    frames: 9,
    frameMs: 150,
    onFrame: index => shown.push(index),
    onWriting: value => writingStates.push(value),
    ...options
  });
  return { player, shown, writingStates, tick: ms => t.mock.timers.tick(ms) };
}

test('Little Scribe rests on frame 0 and runs nothing until the writer types', t => {
  const { player, shown, writingStates, tick } = makePlayer(t);
  tick(10_000);
  assert.equal(player.frame, 0);
  assert.equal(player.writing, false);
  assert.deepEqual(shown, [], 'no repaints while resting');
  assert.deepEqual(writingStates, []);
});

test('Typing wakes the cat and loops the writing frames without flashing the resting pose', t => {
  const { player, shown, writingStates, tick } = makePlayer(t);
  player.pulse();
  assert.deepEqual(writingStates, [true]);
  assert.equal(player.frame, 1, 'it wakes straight into the writing loop');
  // Keep typing for a while: a keystroke every 300ms for 6 seconds.
  for (let elapsed = 0; elapsed < 6000; elapsed += 300) { player.pulse(); tick(300); }
  assert.equal(player.writing, true, 'it keeps writing while keys keep arriving');
  assert.ok(shown.length > 20, 'the loop is stepping');
  assert.ok(shown.every(index => index >= 1 && index <= 8), 'frames stay inside the writing loop: ' + [...new Set(shown)]);
  assert.deepEqual([...new Set(shown)].sort((a, b) => a - b), [1, 2, 3, 4, 5, 6, 7, 8], 'every writing frame is used');
});

test('A quiet moment later the cat returns to rest and stops completely', t => {
  const { player, shown, writingStates, tick } = makePlayer(t);
  player.pulse();
  tick(400);
  tick(REST_AFTER_MS);
  assert.equal(player.frame, 0, 'back to the resting pose');
  assert.equal(player.writing, false);
  assert.deepEqual(writingStates, [true, false]);
  const settledFrames = shown.length;
  tick(30_000);
  assert.equal(shown.length, settledFrames, 'no timer keeps running once it rests');
});

test('Pausing then typing again wakes it again, and each key postpones resting', t => {
  const { player, writingStates, tick } = makePlayer(t);
  player.pulse();
  tick(REST_AFTER_MS - 100);
  player.pulse();                       // a key just before the cat would have rested
  tick(REST_AFTER_MS - 100);
  assert.equal(player.writing, true, 'the second key postponed resting');
  tick(200);
  assert.equal(player.writing, false);
  player.pulse();
  assert.equal(player.writing, true);
  assert.deepEqual(writingStates, [true, false, true]);
});

test('With reduced motion the cat never animates: one writing pose while typing, rest after', t => {
  const { player, shown, tick } = makePlayer(t, { reducedMotion: true });
  player.pulse();
  tick(REST_AFTER_MS - 50);
  assert.equal(shown.length, 1, 'a single static pose, no stepping');
  assert.ok(shown[0] >= 1, 'it is a writing pose, not the resting one');
  tick(100);
  assert.equal(player.frame, 0);
});

test('Destroying the player stops its timers (switching cats or leaving the editor)', t => {
  const { player, shown, tick } = makePlayer(t);
  player.pulse();
  tick(300);
  player.destroy();
  const count = shown.length;
  tick(20_000);
  assert.equal(shown.length, count);
});

test('Every Little Scribe sprite sheet is real, small and matches its catalogue entry', async () => {
  const catalogue = await read('src/components/littleScribeCats.js');
  const entries = [...catalogue.matchAll(/\{ id: '([a-z]+)', name: '([^']+)', url: \w+, frames: (\d+), width: (\d+), height: (\d+), frameMs: (\d+) \}/g)];
  assert.ok(entries.length >= 6, 'several companions are offered');
  const ids = new Set();
  for (const [, id, name, frames, width, height, frameMs] of entries) {
    assert.ok(!ids.has(id), `duplicate id ${id}`); ids.add(id);
    assert.ok(name.length > 1);
    assert.ok(Number(frameMs) >= 100 && Number(frameMs) <= 300, `${id} frame timing`);
    const bytes = await readFile(new URL(`assets/little-scribe/${id}.webp`, root));
    assert.equal(bytes.toString('ascii', 0, 4), 'RIFF');
    assert.equal(bytes.toString('ascii', 8, 12), 'WEBP');
    assert.ok(bytes.length < 400 * 1024, `${id} should stay light (${bytes.length} bytes)`);
    // Extended WebP header: canvas size is stored minus one in 24-bit little endian.
    assert.equal(bytes.toString('ascii', 12, 16), 'VP8X', `${id} carries transparency`);
    const canvasW = 1 + (bytes[24] | (bytes[25] << 8) | (bytes[26] << 16));
    const canvasH = 1 + (bytes[27] | (bytes[28] << 8) | (bytes[29] << 16));
    assert.equal(canvasW, Number(frames) * Number(width), `${id} sheet width = frames x frame width`);
    assert.equal(canvasH, Number(height), `${id} sheet height`);
  }
  assert.ok(catalogue.includes("DEFAULT_SCRIBE_CAT = 'laurel'"));
  assert.ok(ids.has('laurel'));
});

test('The editor wires the cat to the writer’s own edits only, with a toggle and a way to change cats', async () => {
  const [scribe, editor, app] = await Promise.all([
    read('src/components/LittleScribe.jsx'),
    read('src/components/ManuscriptEditor.jsx'),
    read('src/App.jsx')
  ]);
  assert.ok(scribe.includes('forwardRef'));
  assert.ok(scribe.includes('aria-hidden="true"'), 'the decorative cat is hidden from assistive tech');
  assert.ok(scribe.includes("matchMedia?.('(prefers-reduced-motion: reduce)')"));
  assert.ok(scribe.includes('createScribePlayer('));
  // Typing moves the cat; layout syncs (addToHistory false) must not.
  assert.ok(editor.includes("transaction?.docChanged && transaction.getMeta('addToHistory') !== false"));
  assert.ok(editor.includes('<LittleScribe ref={scribeRef} enabled={littleScribeOn} catId={littleScribeCat.id} />'));
  assert.ok(editor.includes('preferences.littleScribe !== false'));
  assert.ok(editor.includes('changeLayout({ littleScribe: !littleScribeOn })'), 'View menu can put the cat to sleep');
  assert.ok(editor.includes('nextScribeCat(littleScribeCat.id).id'), 'View menu can call another cat');
  assert.ok(app.includes("['zoom', 'littleScribe', 'littleScribeCat']"), 'cat changes do not raise a settings toast');
});

test('Nothing animates in CSS while the cat rests, and it steps aside on narrow windows', async () => {
  const css = await read('src/styles-polish.css');
  assert.equal(/@keyframes\s+scribe/.test(css), false, 'the cat is driven by the player, not endless CSS loops');
  assert.ok(css.includes('@media (max-width: 1380px) { .little-scribe { display: none; } }'));
  assert.ok(css.includes('pointer-events: none'), 'the cat never blocks clicks');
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
