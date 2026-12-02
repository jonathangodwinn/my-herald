import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const read = path => readFile(new URL(path, root), 'utf8');

const playerSource = await read('src/components/littleScribePlayer.js');
const {
  createScribePlayer,
  IDLE_AFTER_MS,
  SLEEP_AFTER_MS,
  PAGE_ANIMATION_MS,
  IDLE_BLINK_MS
} = await import('data:text/javascript;base64,' + Buffer.from(playerSource).toString('base64'));

function makePlayer(t, options = {}) {
  t.mock.timers.enable({ apis: ['setInterval', 'setTimeout'] });
  const shown = [];
  const states = [];
  const pages = [];
  const player = createScribePlayer({
    frames: 9,
    frameMs: 150,
    onFrame: index => shown.push(index),
    onState: state => states.push(state),
    onPage: active => pages.push(active),
    ...options
  });
  return { player, shown, states, pages, tick: ms => t.mock.timers.tick(ms) };
}

test('The companion rests without timers or repainting until the writer types', t => {
  const { player, shown, states, tick } = makePlayer(t);
  tick(60_000);
  assert.equal(player.frame, 0);
  assert.equal(player.state, 'rest');
  assert.equal(player.writing, false);
  assert.deepEqual(shown, []);
  assert.deepEqual(states, []);
});

test('Writing loops continuously and survives ordinary pauses between words', t => {
  const { player, shown, states, tick } = makePlayer(t);
  player.pulse();
  assert.equal(player.state, 'writing');
  assert.equal(player.frame, 1);

  // The writer pauses for 900ms between bursts. The cat should keep its writing loop going.
  for (let elapsed = 0; elapsed < 7_200; elapsed += 900) {
    tick(900);
    player.pulse();
  }
  assert.equal(player.state, 'writing');
  assert.ok(shown.length > 35, 'the animation keeps cycling while the writer is active');
  assert.deepEqual(
    [...new Set(shown.filter(index => index > 0))].sort((a, b) => a - b),
    [1, 2, 3, 4, 5, 6, 7, 8],
    'all writing frames participate in the continuous loop'
  );
  tick(IDLE_AFTER_MS - 1);
  assert.equal(player.state, 'writing');
  tick(1);
  assert.equal(player.state, 'idle');
  assert.equal(player.frame, 0);
  assert.deepEqual(states.slice(0, 2), ['writing', 'idle']);
});

test('After writing stops the cat idles, blinks occasionally, then falls asleep', t => {
  const { player, shown, states, tick } = makePlayer(t);
  player.pulse();
  tick(IDLE_AFTER_MS);
  assert.equal(player.state, 'idle');
  assert.equal(player.frame, 0);

  tick(IDLE_BLINK_MS);
  assert.equal(player.frame, 1, 'idle includes a small blink');
  tick(180);
  assert.equal(player.frame, 0, 'the blink settles back to the resting pose');

  tick(SLEEP_AFTER_MS);
  assert.equal(player.state, 'sleeping');
  assert.equal(player.frame, 1, 'the closed-eye pose is held while sleeping');
  assert.deepEqual(states, ['writing', 'idle', 'sleeping']);
  assert.ok(shown.length >= 4);
});

test('Typing wakes the cat from sleep and cancels the old sleep lifecycle', t => {
  const { player, states, tick } = makePlayer(t);
  player.pulse();
  tick(IDLE_AFTER_MS);
  tick(SLEEP_AFTER_MS);
  assert.equal(player.state, 'sleeping');

  player.pulse();
  assert.equal(player.state, 'writing');
  assert.equal(player.writing, true);
  assert.deepEqual(states, ['writing', 'idle', 'sleeping', 'writing']);

  tick(IDLE_AFTER_MS - 1);
  assert.equal(player.state, 'writing');
});

test('A new folio wakes the companion and animates a fresh sheet onto its desk', t => {
  const { player, states, pages, tick } = makePlayer(t);
  player.newPage();
  assert.equal(player.state, 'writing');
  assert.deepEqual(pages, [true]);
  tick(PAGE_ANIMATION_MS);
  assert.deepEqual(pages, [true, false]);
  assert.ok(states.includes('writing'));
});

test('Reduced-motion mode keeps each pose still and disables the writing loop', t => {
  const { player, shown, tick } = makePlayer(t, { reducedMotion: true });
  player.pulse();
  tick(20_000);
  assert.equal(player.state, 'idle');
  assert.ok(shown.length <= 2, 'no interval is repainting frames');
  tick(SLEEP_AFTER_MS);
  assert.equal(player.state, 'sleeping');
});

test('Destroying the player clears every timer and prevents callbacks after unmount', t => {
  const { player, shown, states, pages, tick } = makePlayer(t);
  player.pulse();
  player.newPage();
  tick(300);
  player.destroy();
  const shownCount = shown.length;
  const stateCount = states.length;
  const pageCount = pages.length;
  tick(120_000);
  assert.equal(shown.length, shownCount);
  assert.equal(states.length, stateCount);
  assert.equal(pages.length, pageCount);
});

test('Every companion sprite sheet matches its catalogue entry and stays lightweight', async () => {
  const catalogue = await read('src/components/littleScribeCats.js');
  const entries = [...catalogue.matchAll(/\{ id: '([a-z]+)', name: '([^']+)', url: \w+, frames: (\d+), width: (\d+), height: (\d+), frameMs: (\d+) \}/g)];
  assert.equal(entries.length, 7);
  const ids = new Set();
  for (const [, id, name, frames, width, height, frameMs] of entries) {
    assert.ok(!ids.has(id), `duplicate id ${id}`);
    ids.add(id);
    assert.ok(name.length > 1);
    assert.ok(Number(frameMs) >= 100 && Number(frameMs) <= 300, `${id} frame timing`);
    const bytes = await readFile(new URL(`assets/little-scribe/${id}.webp`, root));
    assert.equal(bytes.toString('ascii', 0, 4), 'RIFF');
    assert.equal(bytes.toString('ascii', 8, 12), 'WEBP');
    assert.ok(bytes.length < 400 * 1024, `${id} should stay light (${bytes.length} bytes)`);
    assert.equal(bytes.toString('ascii', 12, 16), 'VP8X', `${id} carries transparency`);
    const canvasW = 1 + (bytes[24] | (bytes[25] << 8) | (bytes[26] << 16));
    const canvasH = 1 + (bytes[27] | (bytes[28] << 8) | (bytes[29] << 16));
    assert.equal(canvasW, Number(frames) * Number(width), `${id} sheet width = frames x frame width`);
    assert.equal(canvasH, Number(height), `${id} sheet height`);
  }
  assert.ok(catalogue.includes("DEFAULT_SCRIBE_CAT = 'laurel'"));
  assert.ok(ids.has('laurel'));
});

test('The editor pulses only for real typing and wakes the Scribe when a new page appears', async () => {
  const [scribe, editor, app] = await Promise.all([
    read('src/components/LittleScribe.jsx'),
    read('src/components/ManuscriptEditor.jsx'),
    read('src/App.jsx')
  ]);
  assert.ok(scribe.includes('forwardRef'));
  assert.ok(scribe.includes('aria-hidden="true"'));
  assert.ok(scribe.includes("matchMedia?.('(prefers-reduced-motion: reduce)')"));
  assert.ok(scribe.includes('onState: setState'));
  assert.ok(scribe.includes('onPage: setPageArriving'));
  assert.ok(scribe.includes('newPage: () => playerRef.current?.newPage()'));
  assert.ok(editor.includes("transaction?.docChanged && transaction.getMeta('addToHistory') !== false"));
  assert.ok(editor.includes('scribeRef.current?.pulse()'));
  assert.ok(editor.includes('scribeRef.current?.newPage()'));
  assert.ok(editor.includes('<LittleScribe ref={scribeRef} enabled={littleScribeOn} catId={littleScribeCat.id} />'));
  assert.ok(editor.includes('className="paper-zoom-frame"'));
  assert.ok(editor.includes('preferences.littleScribe !== false'));
  assert.ok(editor.includes('changeLayout({ littleScribe: !littleScribeOn })'));
  assert.ok(editor.includes('nextScribeCat(littleScribeCat.id).id'));
  assert.ok(app.includes("['zoom', 'littleScribe', 'littleScribeCat']"));
});

test('The Scribe is compact, lives in the ribbon nook and respects narrow screens', async () => {
  const css = await read('src/styles-polish.css');
  assert.ok(css.includes('top: clamp(190px, 24vh, 222px)'));
  assert.ok(css.includes('width: clamp(88px, 7.3vw, 118px)'));
  assert.ok(css.includes('.little-scribe.is-writing .little-scribe-sprite'));
  assert.ok(css.includes('.little-scribe.is-idle .little-scribe-sprite'));
  assert.ok(css.includes('.little-scribe.is-sleeping::after'));
  assert.ok(css.includes('.little-scribe.is-page-arriving .little-scribe-paper'));
  assert.ok(css.includes('@media (max-width: 1080px)'));
  assert.ok(css.includes('pointer-events: none'));
});

test('Parchment is quiet and clean, with no dotted texture or false inner margin rails', async () => {
  const css = await read('src/styles-polish.css');
  assert.ok(css.includes('A quiet, warm parchment wash'));
  assert.equal(css.includes('radial-gradient(circle at 50% 50%'), false);
  assert.equal(css.includes('background-size: 100% 100%, 100% 100%, 5px 5px'), false);
  assert.ok(css.includes('border-left: 0 !important'));
  assert.ok(css.includes('border-right: 0 !important'));
  assert.ok(css.includes('p:has(> br.ProseMirror-trailingBreak)'));
});

test('Zoomed folios reserve their displayed width, so smaller sheets remain centered', async () => {
  const [editor, css] = await Promise.all([
    read('src/components/ManuscriptEditor.jsx'),
    read('src/styles-polish.css')
  ]);
  assert.ok(editor.includes('className="paper-zoom-frame"'));
  assert.ok(css.includes('.paper-zoom-frame'));
  assert.ok(css.includes('width: calc(var(--paper-page-width, 794px) * var(--user-zoom, 1))'));
});

test('Settings saves send only what changed, so a stale copy cannot revert the theme', async () => {
  const app = await read('src/App.jsx');
  assert.ok(app.includes('window.herald.savePreferences(updates)'));
  assert.equal(app.includes('savePreferences({ ...preferences'), false);
});

test('The sidebar shows the real Herald crest large, uncropped and unframed', async () => {
  const [app, css] = await Promise.all([read('src/App.jsx'), read('src/styles-polish.css')]);
  assert.ok(app.includes('<img src={heraldLogoUrl} alt="My Herald" />'));
  assert.ok(css.includes('.brand-mark.brand-herald-mark') && css.includes('border: 0 !important'));
  assert.ok(css.includes('object-fit: contain !important'));
  assert.ok(css.includes('mask-image: radial-gradient(circle closest-side'));
});
