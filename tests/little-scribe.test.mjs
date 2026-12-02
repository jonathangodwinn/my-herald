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
  IDLE_BLINK_MIN_MS,
  WRITING_CHOREOGRAPHIES
} = await import('data:text/javascript;base64,' + Buffer.from(playerSource).toString('base64'));

function makePlayer(t, options = {}) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const shown = [];
  const states = [];
  const pages = [];
  const values = [0.12, 0.72, 0.34, 0.88, 0.46, 0.21, 0.63];
  let randomIndex = 0;
  const player = createScribePlayer({
    frames: 9,
    frameMs: 92,
    random: () => values[(randomIndex++) % values.length],
    onFrame: (frame, blendMs) => shown.push({ frame, blendMs }),
    onState: state => states.push(state),
    onPage: active => pages.push(active),
    ...options
  });
  return { player, shown, states, pages, tick: ms => t.mock.timers.tick(ms) };
}

test('The original companion rests without timers or repainting until the writer types', t => {
  const { player, shown, states, tick } = makePlayer(t);
  tick(60_000);
  assert.equal(player.frame, 0);
  assert.equal(player.state, 'rest');
  assert.equal(player.writing, false);
  assert.deepEqual(shown, []);
  assert.deepEqual(states, []);
});

test('Writing uses varied continuous stroke rhythms and gently blends between original poses', t => {
  const { player, shown, tick } = makePlayer(t);
  player.pulse();
  assert.equal(player.state, 'writing');

  // Advance in small slices so the fake clock observes each scheduled frame,
  // while keeping the writer's pauses shorter than the settle delay.
  for (let step = 0; step < 90; step += 1) {
    tick(100);
    if ((step + 1) % 8 === 0) player.pulse();
  }
  assert.equal(player.state, 'writing');
  assert.ok(shown.length > 55, 'the writing animation keeps running during the session');
  assert.ok(shown.every(entry => entry.frame >= 1 && entry.frame <= 8));
  assert.deepEqual(
    [...new Set(shown.map(entry => entry.frame))].sort((a, b) => a - b),
    [1, 2, 3, 4, 5, 6, 7, 8],
    'the complete set of writing poses participates'
  );
  assert.ok(shown.some(entry => entry.blendMs > 0 && entry.blendMs <= 50),
    'the original art poses cross-fade instead of snapping');
  assert.ok(WRITING_CHOREOGRAPHIES.length >= 4, 'the player has several different gesture phrases');
  tick(IDLE_AFTER_MS);
  assert.equal(player.state, 'idle');
});

test('A pause leads to blinking idle, followed by sleep after a longer quiet spell', t => {
  const { player, shown, states, tick } = makePlayer(t, { random: () => 0 });
  player.pulse();
  tick(IDLE_AFTER_MS);
  assert.equal(player.state, 'idle');
  assert.equal(player.frame, 0);

  tick(IDLE_BLINK_MIN_MS + 1);
  assert.equal(player.frame, 1, 'the idle companion blinks');
  tick(180);
  assert.equal(player.frame, 0, 'the blink settles into its resting pose');

  tick(SLEEP_AFTER_MS);
  assert.equal(player.state, 'sleeping');
  assert.equal(player.frame, 1, 'sleep holds the original closed-eye pose');
  assert.deepEqual(states.slice(0, 3), ['writing', 'idle', 'sleeping']);
  assert.ok(shown.length >= 4);
});

test('Typing wakes the sleeping companion and restarts its writing cycle', t => {
  const { player, states, tick } = makePlayer(t);
  player.pulse();
  tick(IDLE_AFTER_MS);
  tick(SLEEP_AFTER_MS);
  assert.equal(player.state, 'sleeping');

  player.pulse();
  assert.equal(player.state, 'writing');
  assert.equal(player.writing, true);
  assert.deepEqual(states.slice(-1), ['writing']);
});

test('A fresh folio plays a paper-handling gesture and then settles the new sheet on the desk', t => {
  const { player, states, pages, shown, tick } = makePlayer(t);
  player.newPage();
  assert.equal(player.state, 'fetching');
  assert.deepEqual(pages, [true]);

  tick(PAGE_ANIMATION_MS);
  assert.deepEqual(pages, [true, false]);
  assert.equal(player.state, 'idle');
  assert.ok(shown.some(entry => entry.frame >= 3), 'the original drawing poses perform the paper gesture');
  assert.deepEqual(states.slice(0, 2), ['fetching', 'idle']);
});

test('Getting a new folio during an active writing session returns the cat to writing', t => {
  const { player, states, tick } = makePlayer(t);
  player.pulse();
  assert.equal(player.state, 'writing');

  player.newPage();
  assert.equal(player.state, 'fetching');
  tick(PAGE_ANIMATION_MS);

  assert.equal(player.state, 'writing');
  assert.ok(states.includes('fetching'));
});

test('Reduced-motion mode keeps the poses still while retaining idle and sleep behaviour', t => {
  const { player, shown, tick } = makePlayer(t, { reducedMotion: true });
  player.pulse();
  const afterWake = shown.length;
  tick(IDLE_AFTER_MS - 1);
  assert.equal(shown.length, afterWake, 'no frame animation timer runs');
  tick(1);
  assert.equal(player.state, 'idle');
  assert.equal(shown.length, afterWake + 1);
  tick(SLEEP_AFTER_MS);
  assert.equal(player.state, 'sleeping');
});

test('Destroying the player clears every timer and prevents later callbacks', t => {
  const { player, shown, states, pages, tick } = makePlayer(t);
  player.pulse();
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

test('All seven original companion sprite sheets remain unchanged and match the catalogue', async () => {
  const catalogue = await read('src/components/littleScribeCats.js');
  const entries = [...catalogue.matchAll(/\{ id: '([a-z]+)', name: '([^']+)', url: \w+, frames: (\d+), width: (\d+), height: (\d+), frameMs: (\d+) \}/g)];
  assert.equal(entries.length, 7);
  const ids = new Set();
  for (const [, id, name, frames, width, height, frameMs] of entries) {
    assert.ok(!ids.has(id), `duplicate companion id: ${id}`);
    ids.add(id);
    assert.ok(name.length > 1);
    assert.ok(Number(frameMs) >= 100 && Number(frameMs) <= 300, `${id} animation cadence`);
    const bytes = await readFile(new URL(`assets/little-scribe/${id}.webp`, root));
    assert.equal(bytes.toString('ascii', 0, 4), 'RIFF');
    assert.equal(bytes.toString('ascii', 8, 12), 'WEBP');
    assert.ok(bytes.length < 400 * 1024, `${id} should stay lightweight`);
    assert.equal(bytes.toString('ascii', 12, 16), 'VP8X', `${id} retains transparency`);
    const canvasW = 1 + (bytes[24] | (bytes[25] << 8) | (bytes[26] << 16));
    const canvasH = 1 + (bytes[27] | (bytes[28] << 8) | (bytes[29] << 16));
    assert.equal(canvasW, Number(frames) * Number(width));
    assert.equal(canvasH, Number(height));
  }
  assert.ok(catalogue.includes("DEFAULT_SCRIBE_CAT = 'laurel'"));
  assert.ok(ids.has('laurel'));
});

test('The Scribe is permanently docked in the ribbon, outside manuscript zoom', async () => {
  const [scribe, editor, css] = await Promise.all([
    read('src/components/LittleScribe.jsx'),
    read('src/components/ManuscriptEditor.jsx'),
    read('src/styles-polish.css')
  ]);
  assert.ok(scribe.includes('little-scribe-sprite-layer'));
  assert.ok(scribe.includes('onFrame: showFrame'));
  assert.ok(editor.includes('<div className="ribbon-tools-area">'));
  assert.ok(editor.includes('<div className="little-scribe-dock">'));
  assert.ok(editor.includes('<LittleScribe ref={scribeRef} enabled={littleScribeOn} catId={littleScribeCat.id} />'));
  assert.equal(editor.includes('document.documentElement.style.setProperty'), false);
  assert.ok(css.includes('.little-scribe-dock'));
  assert.ok(css.includes('width:clamp(58px,6.1vw,84px)'));
  assert.equal(css.includes('.little-scribe { display: none; }'), false);
  assert.ok(css.includes('pointer-events:none'));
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
  assert.ok(editor.includes('}, [editor, paperHeight, zoomScale]);'), 'pagination measurement follows live zoom');
  assert.ok(editor.includes('}, [onSaveNow, editor, zoomScale]);'), 'the keyboard page-break command follows live zoom');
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
