import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const read = path => readFile(new URL(path, root), 'utf8');

const playerSource = await read('src/components/littleScribePlayer.js');
const {
  createScribePlayer,
  isScribeKeyInput,
  IDLE_AFTER_MS,
  SLEEP_AFTER_MS,
  PAGE_ANIMATION_MS
} = await import('data:text/javascript;base64,' + Buffer.from(playerSource).toString('base64'));

function makePlayer(t, options = {}) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const shown = [];
  const states = [];
  const pages = [];
  const player = createScribePlayer({
    frames: 9,
    onFrame: frame => shown.push(frame),
    onState: state => states.push(state),
    onPage: active => pages.push(active),
    ...options
  });
  return { player, shown, states, pages, tick: ms => t.mock.timers.tick(ms) };
}

test('The original companion rests without timers or repainting until a key is pressed', t => {
  const { player, shown, states, tick } = makePlayer(t);
  tick(60_000);
  assert.equal(player.frame, 0);
  assert.equal(player.state, 'rest');
  assert.equal(player.writing, false);
  assert.deepEqual(shown, []);
  assert.deepEqual(states, []);
});

test('Each real key press immediately advances exactly one original writing pose', t => {
  const { player, shown } = makePlayer(t);
  for (let expected = 1; expected <= 8; expected += 1) {
    assert.equal(player.pressKey(), true);
    assert.equal(player.frame, expected);
    assert.equal(shown.at(-1), expected);
  }
  player.pressKey();
  assert.equal(player.frame, 1, 'the original stroke sequence wraps cleanly');
  assert.equal(shown.length, 9);
  assert.equal(player.state, 'writing');
});

test('The writing pose does not run ahead of the keyboard between real key presses', t => {
  const { player, shown, tick } = makePlayer(t);
  player.pressKey();
  const firstFrame = player.frame;
  tick(100);
  tick(100);
  tick(100);
  assert.equal(player.frame, firstFrame);
  assert.equal(shown.length, 1, 'no independent animation interval is repainting frames');
  player.pressKey();
  assert.equal(player.frame, 2);
  assert.equal(shown.length, 2);
});

test('A quiet pause returns to rest after the short key-input settle delay', t => {
  const { player, shown, tick } = makePlayer(t);
  player.pressKey();
  tick(IDLE_AFTER_MS - 1);
  assert.equal(player.state, 'writing');
  assert.equal(player.frame, 1);
  tick(1);
  assert.equal(player.state, 'idle');
  assert.equal(player.frame, 0);
  assert.equal(shown.at(-1), 0);
});

test('The companion eventually sleeps and a new key press wakes her immediately', t => {
  const { player, tick } = makePlayer(t);
  player.pressKey();
  tick(IDLE_AFTER_MS);
  assert.equal(player.state, 'idle');
  tick(SLEEP_AFTER_MS);
  assert.equal(player.state, 'sleeping');
  assert.equal(player.frame, 0);
  player.pressKey();
  assert.equal(player.state, 'writing');
  assert.equal(player.frame, 1);
});

test('A new folio plays its separate paper-fetch gesture and returns to idle', t => {
  const { player, states, pages, shown, tick } = makePlayer(t);
  player.newPage();
  assert.equal(player.state, 'fetching');
  assert.deepEqual(pages, [true]);
  tick(PAGE_ANIMATION_MS);
  assert.deepEqual(pages, [true, false]);
  assert.equal(player.state, 'idle');
  assert.deepEqual(states.slice(0, 2), ['fetching', 'idle']);
  assert.ok(shown.some(frame => frame >= 6), 'the page gesture uses the original paper-handling poses');
});

test('A page created while typing returns to the last writing pose', t => {
  const { player, tick } = makePlayer(t);
  player.pressKey();
  player.pressKey();
  assert.equal(player.frame, 2);
  player.newPage();
  assert.equal(player.state, 'fetching');
  tick(PAGE_ANIMATION_MS);
  assert.equal(player.state, 'writing');
  assert.equal(player.frame, 2);
});

test('A new key takes priority over the page gesture and cannot be overwritten by its timer', t => {
  const { player, pages, tick } = makePlayer(t);
  player.newPage();
  tick(180);
  player.pressKey();
  assert.equal(player.state, 'writing');
  assert.equal(player.frame, 1);
  assert.deepEqual(pages, [true, false]);
  tick(1_000);
  assert.equal(player.state, 'idle');
  assert.equal(player.frame, 0);
});

test('Reduced-motion mode still reacts to discrete key edges without running frame timers', t => {
  const { player, shown, tick } = makePlayer(t, { reducedMotion: true });
  player.pressKey();
  assert.equal(player.frame, 1);
  const frameCount = shown.length;
  tick(200);
  assert.equal(shown.length, frameCount);
  player.pressKey();
  assert.equal(player.frame, 1);
  assert.equal(shown.length, frameCount);
});

test('Destroying the player clears timers and prevents later callbacks', t => {
  const { player, shown, states, pages, tick } = makePlayer(t);
  player.pressKey();
  player.newPage();
  tick(250);
  player.destroy();
  const shownCount = shown.length;
  const stateCount = states.length;
  const pageCount = pages.length;
  tick(120_000);
  assert.equal(shown.length, shownCount);
  assert.equal(states.length, stateCount);
  assert.equal(pages.length, pageCount);
});

test('Only actual typing keys count; modifiers, shortcuts and held-key repeats are ignored', () => {
  assert.equal(isScribeKeyInput({ key: 'a' }), true);
  assert.equal(isScribeKeyInput({ key: ' ' }), true);
  assert.equal(isScribeKeyInput({ key: 'Enter' }), true);
  assert.equal(isScribeKeyInput({ key: 'Backspace' }), true);
  assert.equal(isScribeKeyInput({ key: 'Delete' }), true);
  assert.equal(isScribeKeyInput({ key: 'A', shiftKey: true }), true);
  assert.equal(isScribeKeyInput({ key: 'a', repeat: true }), false);
  assert.equal(isScribeKeyInput({ key: 'a', ctrlKey: true }), false);
  assert.equal(isScribeKeyInput({ key: 'a', metaKey: true }), false);
  assert.equal(isScribeKeyInput({ key: 'a', altKey: true }), false);
  assert.equal(isScribeKeyInput({ key: 'a', isComposing: true }), false);
  assert.equal(isScribeKeyInput({ key: 'ArrowLeft' }), false);
  assert.equal(isScribeKeyInput({ key: 'Shift' }), false);
  assert.equal(isScribeKeyInput({ key: 'Escape' }), false);
});

test('All seven original companion sprite sheets remain unchanged and match the catalogue', async () => {
  const catalogue = await read('src/components/littleScribeCats.js');
  const entries = [...catalogue.matchAll(/\{ id: '([a-z]+)', name: '([^']+)', url: \w+, frames: (\d+), width: (\d+), height: (\d+), frameMs: (\d+) \}/g)];
  assert.equal(entries.length, 7);
  const ids = new Set();
  for (const [, id, name, frames, width, height, frameMs] of entries) {
    assert.ok(!ids.has(id), `duplicate companion id: ${id}`);
    ids.add(id);
    assert.ok(name.length > 1);
    assert.ok(Number(frameMs) >= 100 && Number(frameMs) <= 300);
    const bytes = await readFile(new URL(`assets/little-scribe/${id}.webp`, root));
    assert.equal(bytes.toString('ascii', 0, 4), 'RIFF');
    assert.equal(bytes.toString('ascii', 8, 12), 'WEBP');
    assert.ok(bytes.length < 400 * 1024);
    assert.equal(bytes.toString('ascii', 12, 16), 'VP8X');
    const canvasW = 1 + (bytes[24] | (bytes[25] << 8) | (bytes[26] << 16));
    const canvasH = 1 + (bytes[27] | (bytes[28] << 8) | (bytes[29] << 16));
    assert.equal(canvasW, Number(frames) * Number(width));
    assert.equal(canvasH, Number(height));
  }
  assert.ok(catalogue.includes("DEFAULT_SCRIBE_CAT = 'laurel'"));
  assert.ok(ids.has('laurel'));
});

test('The Scribe uses one sprite layer with direct frame updates and no cross-fade', async () => {
  const [scribe, editor, player, css] = await Promise.all([
    read('src/components/LittleScribe.jsx'),
    read('src/components/ManuscriptEditor.jsx'),
    read('src/components/littleScribePlayer.js'),
    read('src/styles-polish.css')
  ]);
  assert.ok(scribe.includes('className="little-scribe-sprite"'));
  assert.equal(scribe.includes('little-scribe-sprite-layer'), false);
  assert.equal(scribe.includes('requestAnimationFrame'), false);
  assert.ok(scribe.includes('backgroundPosition ='));
  assert.ok(player.includes('function pressKey()'));
  assert.equal(player.includes('scheduleWritingFrame'), false);
  assert.equal(editor.includes('transaction?.docChanged && transaction.getMeta'), false);
  assert.ok(css.includes('.little-scribe-sprite {'));
  assert.ok(css.includes('background-position:0 0'));
  assert.equal(css.includes('opacity:0; will-change:opacity'), false);
});

test('The editor drives the Scribe from key-down edges before the document update', async () => {
  const editor = await read('src/components/ManuscriptEditor.jsx');
  assert.ok(editor.includes("import { isScribeKeyInput }"));
  assert.ok(editor.includes("root.addEventListener('keydown', onKeyDown, true)"));
  assert.ok(editor.includes('if (isScribeKeyInput(event)) scribeRef.current?.pressKey()'));
  assert.ok(editor.includes("root.addEventListener('paste', onPaste, true)"));
  assert.ok(editor.includes("root.addEventListener('drop', onPaste, true)"));
});

test('The Scribe remains docked in the ribbon, outside manuscript zoom', async () => {
  const [editor, css] = await Promise.all([
    read('src/components/ManuscriptEditor.jsx'),
    read('src/styles-polish.css')
  ]);
  assert.ok(editor.includes('<div className="ribbon-tools-area">'));
  assert.ok(editor.includes('<div className="little-scribe-dock">'));
  assert.ok(editor.includes('<LittleScribe ref={scribeRef} enabled={littleScribeOn} catId={littleScribeCat.id} />'));
  assert.ok(css.includes('.little-scribe-dock'));
  assert.equal(css.includes('.little-scribe { display: none; }'), false);
});

test('Zoom reserves the displayed width and full height of the separated page stack', async () => {
  const [editor, css] = await Promise.all([
    read('src/components/ManuscriptEditor.jsx'),
    read('src/styles-polish.css')
  ]);
  assert.ok(editor.includes('paperContentHeight'));
  assert.ok(editor.includes('const zoomScale'));
  assert.ok(editor.includes('ref={paperSurfaceRef}'));
  assert.ok(editor.includes('Math.ceil(paperWidth * zoomScale)'));
  assert.ok(editor.includes('Math.ceil(paperContentHeight * zoomScale)'));
  assert.ok(editor.includes('}, [editor, paperHeight, zoomScale]);'));
  assert.ok(editor.includes('}, [onSaveNow, editor, zoomScale]);'));
  assert.ok(css.includes('transform:scale(var(--user-zoom,1))!important'));
  assert.ok(css.includes('height:calc(44px / var(--user-zoom,1))!important'));
});

test('The page turn is one bounded leaf animation without a competing light sweep', async () => {
  const css = await read('src/styles-polish.css');
  assert.ok(css.includes('@keyframes little-scribe-page-turn-forward'));
  assert.ok(css.includes('@keyframes little-scribe-page-turn-backward'));
  assert.ok(css.includes('.paper-stage.page-turning::after { animation:none!important;'));
});

test('Parchment remains quiet and its individual page surfaces keep their own boundaries', async () => {
  const css = await read('src/styles-polish.css');
  assert.ok(css.includes('A quiet, warm parchment wash'));
  assert.ok(css.includes('.tiptap-content.rm-with-pagination #pages > .rm-page-break > .page::before'));
  assert.ok(css.includes('border-left: 0 !important'));
  assert.ok(css.includes('border-right: 0 !important'));
  assert.ok(css.includes('p:has(> br.ProseMirror-trailingBreak)'));
});

test('Settings saves send only what changed, so a stale copy cannot revert the theme', async () => {
  const app = await read('src/App.jsx');
  assert.ok(app.includes('window.herald.savePreferences(updates)'));
  assert.equal(app.includes('savePreferences({ ...preferences'), false);
});

test('The sidebar still shows the original Herald crest large and uncropped', async () => {
  const [app, css] = await Promise.all([read('src/App.jsx'), read('src/styles-polish.css')]);
  assert.ok(app.includes('<img src={heraldLogoUrl} alt="My Herald" />'));
  assert.ok(css.includes('.brand-mark.brand-herald-mark') && css.includes('border: 0 !important'));
  assert.ok(css.includes('object-fit: contain !important'));
  assert.ok(css.includes('mask-image: radial-gradient(circle closest-side'));
});
