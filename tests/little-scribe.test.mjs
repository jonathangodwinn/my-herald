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
  PAGE_ANIMATION_MS,
  STALE_KEY_MS
} = await import('data:text/javascript;base64,' + Buffer.from(playerSource).toString('base64'));

function makePlayer(t, options = {}) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const shown = [];
  const states = [];
  const pages = [];
  const player = createScribePlayer({
    frames: 9,
    frameMs: 100,
    idleFrame: 0,
    blinkFrame: 1,
    sleepFrame: 5,
    pickupFrames: [2, 3],
    writingFrames: [4, 5, 6, 7, 8],
    random: () => 0.99,
    onFrame: frame => shown.push(frame),
    onState: state => states.push(state),
    onPage: active => pages.push(active),
    ...options
  });
  return { player, shown, states, pages, tick: ms => t.mock.timers.tick(ms) };
}

test('The companion rests on her selected awake pose between writing sessions', t => {
  const { player, shown, tick } = makePlayer(t);
  assert.equal(player.frame, 0);
  assert.equal(player.state, 'idle');
  assert.equal(player.writing, false);
  tick(1_000);
  assert.equal(player.state, 'idle');
  assert.equal(player.frame, 0);
  assert.equal(shown[0], 0);
});

test('The quill is picked up once, then follows a varied continuous writing motion', t => {
  const { player, shown, tick } = makePlayer(t);
  player.pressKey();
  assert.equal(player.state, 'writing');
  assert.equal(player.frame, 2, 'the pickup gesture starts once');
  tick(100);
  assert.equal(player.frame, 3, 'the pickup gesture completes');
  tick(100);
  assert.equal(player.frame, 4, 'steady writing starts after the pickup');
  player.pressKey();
  assert.equal(player.frame, 4, 'another typing event does not restart the pickup');
  tick(100);
  assert.equal(player.frame, 5);
  tick(100);
  assert.equal(player.frame, 6);
  tick(100);
  assert.equal(player.frame, 7);
  tick(100);
  assert.equal(player.frame, 8);
  tick(100);
  assert.equal(player.frame, 7, 'the writing motion reverses smoothly at the end of the pose sequence');
  const writing = shown.slice(shown.indexOf(4)).filter(frame => frame >= 4);
  assert.equal(new Set(writing.slice(0, 5)).size, 5, 'each writing pose appears once before the sequence turns');
  assert.ok(writing.every((frame, index) => index === 0 || Math.abs(frame - writing[index - 1]) === 1), 'the animation moves between adjacent original poses without frame jumps');
  assert.equal(shown.filter(frame => frame === 2).length, 1, 'the pickup pose is never replayed during steady writing');
  assert.equal(shown.filter(frame => frame === 3).length, 1, 'the pickup sequence is not restarted by later keystrokes');
});

test('A held key keeps the Scribe writing until key-up, then the five-second pause begins', t => {
  const { player, tick } = makePlayer(t);
  player.keyDown({ key: 'a', code: 'KeyA' });
  assert.equal(player.heldKeyCount, 1);
  tick(15_000);
  assert.equal(player.state, 'writing', 'a physical key held longer than five seconds must not time out');
  player.keyDown({ key: 'a', code: 'KeyA', repeat: true });
  assert.equal(player.heldKeyCount, 1, 'auto-repeat does not create duplicate held-key entries');
  tick(5_000);
  assert.equal(player.state, 'writing');
  assert.equal(player.keyUp({ key: 'a', code: 'KeyA' }), true);
  assert.equal(player.heldKeyCount, 0);
  tick(IDLE_AFTER_MS - 1);
  assert.equal(player.state, 'writing');
  tick(1);
  assert.equal(player.state, 'idle', 'the pen is put down exactly five seconds after key-up');
  tick(SLEEP_AFTER_MS - IDLE_AFTER_MS - 1);
  assert.equal(player.state, 'idle');
  tick(1);
  assert.equal(player.state, 'sleeping', 'sleep still occurs 24 seconds after the final key release');
});

test('Multiple held keys must all be released before the pause timer starts', t => {
  const { player, tick } = makePlayer(t);
  player.keyDown({ key: 'a', code: 'KeyA' });
  player.keyDown({ key: 'b', code: 'KeyB' });
  assert.equal(player.heldKeyCount, 2);
  player.keyUp({ key: 'a', code: 'KeyA' });
  tick(7_000);
  assert.equal(player.state, 'writing', 'one remaining held key keeps her writing');
  player.keyUp({ key: 'b', code: 'KeyB' });
  tick(4_999);
  assert.equal(player.state, 'writing');
  tick(1);
  assert.equal(player.state, 'idle');
});

test('Losing window focus releases held keys so the Scribe cannot write forever', t => {
  const { player, tick } = makePlayer(t);
  player.keyDown({ key: 'a', code: 'KeyA' });
  tick(12_000);
  assert.equal(player.state, 'writing');
  assert.equal(player.releaseAllKeys(), true);
  assert.equal(player.heldKeyCount, 0);
  tick(IDLE_AFTER_MS);
  assert.equal(player.state, 'idle');
});

test('A five-second pause puts the pen down, while sleep remains 24 seconds from the last key', t => {
  const { player, tick } = makePlayer(t);
  player.pressKey();
  tick(IDLE_AFTER_MS - 1);
  assert.equal(player.state, 'writing');
  tick(1);
  assert.equal(player.state, 'idle');
  assert.equal(player.frame, 0);
  tick(SLEEP_AFTER_MS - IDLE_AFTER_MS - 1);
  assert.equal(player.state, 'idle');
  tick(1);
  assert.equal(player.state, 'sleeping');
  assert.equal(player.frame, 5);
  player.pressKey();
  assert.equal(player.state, 'writing');
  assert.equal(player.frame, 2);
});

test('The idle companion blinks occasionally and then returns to her awake pose', t => {
  const { player, tick } = makePlayer(t);
  tick(4_200);
  assert.equal(player.state, 'idle');
  assert.equal(player.frame, 1);
  tick(180);
  assert.equal(player.frame, 0);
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

test('A page created during typing resumes the writing sequence after the paper gesture', t => {
  const { player, tick } = makePlayer(t);
  player.pressKey();
  tick(100);
  assert.equal(player.state, 'writing');
  player.newPage();
  assert.equal(player.state, 'fetching');
  tick(PAGE_ANIMATION_MS);
  assert.equal(player.state, 'writing');
  const pagePose = player.frame;
  tick(100);
  assert.notEqual(player.frame, pagePose, 'the original writing sequence resumes after the page arrives');
});

test('A new key takes priority over the page gesture and cannot be overwritten by its timer', t => {
  const { player, pages, tick } = makePlayer(t);
  player.newPage();
  tick(180);
  player.pressKey();
  assert.equal(player.state, 'writing');
  assert.equal(player.frame, 2);
  assert.deepEqual(pages, [true, false]);
  tick(1_000);
  assert.equal(player.state, 'writing', 'the page-fetch timer cannot put the quill down early');
  tick(IDLE_AFTER_MS - 1_000);
  assert.equal(player.state, 'idle');
  assert.equal(player.frame, 0);
});

test('Reduced-motion mode gives one discrete response per key without playing the timed sequence', t => {
  const { player, shown, tick } = makePlayer(t, { reducedMotion: true });
  player.pressKey();
  assert.equal(player.frame, 2);
  const frameCount = shown.length;
  tick(200);
  assert.equal(shown.length, frameCount);
  player.pressKey();
  assert.equal(player.frame, 2, 'reduced motion does not restart the pickup sequence');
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

test('Only typing keys count; modifiers and navigation keys are ignored while held-key repeats are accepted', () => {
  assert.equal(isScribeKeyInput({ key: 'a' }), true);
  assert.equal(isScribeKeyInput({ key: ' ' }), true);
  assert.equal(isScribeKeyInput({ key: 'Enter' }), true);
  assert.equal(isScribeKeyInput({ key: 'Backspace' }), true);
  assert.equal(isScribeKeyInput({ key: 'Delete' }), true);
  assert.equal(isScribeKeyInput({ key: 'A', shiftKey: true }), true);
  assert.equal(isScribeKeyInput({ key: 'a', repeat: true }), true, 'held-key repeats must keep the writer active');
  assert.equal(isScribeKeyInput({ key: 'a', ctrlKey: true }), false);
  assert.equal(isScribeKeyInput({ key: 'a', metaKey: true }), false);
  assert.equal(isScribeKeyInput({ key: 'a', altKey: true }), false);
  assert.equal(isScribeKeyInput({ key: 'a', isComposing: true }), false);
  assert.equal(isScribeKeyInput({ key: 'ArrowLeft' }), false);
  assert.equal(isScribeKeyInput({ key: 'Shift' }), false);
  assert.equal(isScribeKeyInput({ key: 'Escape' }), false);
});

test('All seven companion sprite sheets are real, light and transparent, and match the catalogue', async () => {
  const catalogue = await read('src/components/littleScribeCats.js');
  const entries = [...catalogue.matchAll(/\{ id: '([a-z]+)', name: '([^']+)', url: \w+, frames: (\d+), width: (\d+), height: (\d+), frameMs: (\d+), idleFrame: (\d+), blinkFrame: (\d+), sleepFrame: (\d+), pickupFrames: \[([^\]]+)\], writingFrames: \[([^\]]+)\] \}/g)];
  assert.equal(entries.length, 7);
  const ids = new Set();
  for (const [, id, name, frames, width, height, frameMs, idleFrame, blinkFrame, sleepFrame, pickup, writing] of entries) {
    assert.ok(!ids.has(id), `duplicate companion id: ${id}`);
    ids.add(id);
    assert.ok(name.length > 1);
    assert.ok(Number(frameMs) >= 100 && Number(frameMs) <= 300);
    for (const pose of [idleFrame, blinkFrame, sleepFrame]) {
      assert.ok(Number(pose) >= 0 && Number(pose) < Number(frames), `${id} pose ${pose} must exist in its original sheet`);
    }
    assert.notEqual(Number(idleFrame), Number(sleepFrame), `${id} must not sleep with her awake pose`);
    const pickupFrames = pickup.split(',').map(value => Number(value.trim()));
    const writingFrames = writing.split(',').map(value => Number(value.trim()));
    assert.ok(pickupFrames.length >= 1, `${id} needs a pen-pickup gesture`);
    assert.ok(writingFrames.length >= 3, `${id} needs a sustained writing loop`);
    assert.equal(new Set(writingFrames).size, writingFrames.length, `${id} writing poses should be unique, not a tiny repeated loop`);
    for (const pose of [...pickupFrames, ...writingFrames]) assert.ok(pose >= 0 && pose < Number(frames), `${id} writing pose ${pose} must exist`);
    assert.ok(!writingFrames.some(pose => pickupFrames.includes(pose)), `${id} must keep pickup poses out of the steady-writing sequence`);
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

test('The Scribe uses one sprite layer and plays its original sequence only while typing', async () => {
  const [scribe, editor, player, css] = await Promise.all([
    read('src/components/LittleScribe.jsx'),
    read('src/components/ManuscriptEditor.jsx'),
    read('src/components/littleScribePlayer.js'),
    read('src/styles-polish.css')
  ]);
  assert.ok(scribe.includes('className="little-scribe-sprite"'));
  assert.ok(scribe.includes('className="little-scribe-static-desk"'));
  assert.ok(scribe.includes('className="little-scribe-room"'));
  assert.ok(scribe.includes('little-scribe-painting'));
  assert.ok(scribe.includes('little-scribe-fireplace'));
  assert.ok(scribe.includes('const idlePosition = cat.frames > 1'));
  assert.ok(scribe.indexOf('const idlePosition =') < scribe.indexOf('useEffect(() =>'), 'the initial sprite position must be declared in component scope for JSX');
  assert.equal(scribe.includes('    const idlePosition = cat.frames > 1'), false, 'idlePosition must not be scoped only inside useEffect');
  assert.equal(scribe.includes('little-scribe-sprite-layer'), false);
  assert.equal(scribe.includes('little-scribe-paper'), false, 'the duplicate page must not cover the original paper on the sprite');
  assert.equal(scribe.includes('requestAnimationFrame'), false);
  assert.ok(scribe.includes('backgroundPosition ='));
  assert.ok(player.includes('function keyDown(event = {})'));
  assert.ok(player.includes('function keyUp(event = {})'));
  assert.ok(player.includes('function releaseAllKeys()'));
  assert.ok(player.includes('function scheduleWritingFrame()'));
  assert.ok(player.includes('stepsSinceTurn >= 2'));
  assert.ok(player.includes('IDLE_AFTER_MS = 5_000'));
  assert.ok(player.includes('SLEEP_AFTER_MS = 24_000'));
  assert.ok(editor.includes('scribeRef.current?.keyDown(event)'));
  assert.ok(editor.includes('scribeRef.current?.keyUp(event)'));
  assert.ok(editor.includes("root.addEventListener('keydown', onKeyDown, true)"));
  assert.ok(editor.includes("window.addEventListener('keyup', onKeyUp, true)"));
  assert.ok(editor.includes("window.addEventListener('blur', onWindowBlur)"));
  assert.ok(css.includes('.little-scribe-sprite {'));
  assert.ok(css.includes('.little-scribe-static-desk'));
  assert.ok(css.includes('clip-path:inset(66% 0 0 0)'));
  assert.ok(css.includes('clip-path:inset(0 0 34% 0)'));
  assert.ok(css.includes('.little-scribe-room {'));
  assert.ok(css.includes('.little-scribe-fireplace'));
  assert.ok(css.includes('@keyframes little-scribe-fire-flicker'));
  assert.ok(css.includes('top:3px'));
  assert.ok(css.includes('overflow:hidden'));
  assert.ok(css.includes('repeating-linear-gradient(90deg,#573725'));
  assert.ok(css.includes('transform:none!important'));
  assert.equal(css.includes('.little-scribe-paper'), false);
  assert.equal(css.includes('little-scribe-writing-bob'), false);
  assert.equal(css.includes('opacity:0; will-change:opacity'), false);
});

test('The editor drives the Scribe from key-down edges before the document update', async () => {
  const editor = await read('src/components/ManuscriptEditor.jsx');
  assert.ok(editor.includes("import { isScribeKeyInput }"));
  assert.ok(editor.includes("root.addEventListener('keydown', onKeyDown, true)"));
  assert.ok(editor.includes('if (isScribeKeyInput(event)) scribeRef.current?.keyDown(event)'));
  assert.ok(editor.includes("window.addEventListener('keyup', onKeyUp, true)"));
  assert.ok(editor.includes("window.addEventListener('blur', onWindowBlur)"));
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

test('A key whose release was never seen cannot keep her writing forever', t => {
  let clock = 0;
  const { player, states, tick: tickTimers } = makePlayer(t, { now: () => clock });
  const tick = ms => { clock += ms; tickTimers(ms); };
  player.keyDown({ code: 'KeyA', key: 'a' });
  for (let i = 0; i < 20; i += 1) { tick(100); player.keyDown({ code: 'KeyA', key: 'a', repeat: true }); }
  assert.equal(player.heldKeyCount, 1, 'a key that keeps repeating is held');
  assert.equal(player.state, 'writing');
  // The key-up is lost: nothing more is heard from the key.
  tick(STALE_KEY_MS + 50);
  assert.equal(player.heldKeyCount, 0, 'the silent key is treated as released');
  assert.equal(player.state, 'writing', 'she is still writing; the five-second pause starts now');
  tick(IDLE_AFTER_MS - 100);
  assert.equal(player.state, 'writing');
  tick(200);
  assert.equal(player.state, 'idle');
  assert.deepEqual(states.slice(0, 2), ['writing', 'idle']);
});

test('The catalogue records that the sheets are desk-registered', async () => {
  const notes = await read('src/components/littleScribeCats.js');
  assert.ok(notes.includes('registered so the desk stays planted'));
});
