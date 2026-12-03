import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const read = path => readFile(new URL(path, root), 'utf8');
const load = source => import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));

const {
  createScribePlayer,
  isScribeKeyInput,
  IDLE_AFTER_MS,
  SLEEP_AFTER_MS,
  PAGE_ANIMATION_MS,
  PAGE_GESTURE
} = await load(await read('src/components/littleScribePlayer.js'));
const { buildWritingTimeline, timelineKeyframes, mulberry32 } = await load(await read('src/components/littleScribeTimeline.js'));

// A fake driver records what the player asks the cat to do. The clock moves together with the timers.
function makePlayer(t, options = {}) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let clock = 0;
  const calls = [];
  const states = [];
  const driver = {
    showFrame: frame => calls.push(`frame ${frame}`),
    startWriting: ({ skipPickup } = {}) => calls.push(skipPickup ? 'write (no pickup)' : 'write'),
    putPenDown: () => calls.push('pen down'),
    playGesture: sequence => calls.push(`gesture ${sequence.length}`),
    destroy: () => calls.push('destroy')
  };
  const player = createScribePlayer({
    driver, frames: 9, idleFrame: 0, blinkFrame: 1, sleepFrame: 5,
    onState: state => states.push(state), now: () => clock, ...options
  });
  const tick = ms => { clock += ms; t.mock.timers.tick(ms); };
  return { player, calls, states, tick };
}

test('She rests awake on her chosen pose and only blinks until the writer writes', t => {
  const { player, calls, tick } = makePlayer(t);
  tick(4300);
  assert.equal(player.state, 'idle');
  assert.deepEqual(calls, ['frame 0', 'frame 1']);
  tick(200);
  assert.deepEqual(calls, ['frame 0', 'frame 1', 'frame 0']);
});

test('The quill is picked up once, and she keeps writing for as long as keys keep arriving', t => {
  const { player, calls, states, tick } = makePlayer(t);
  // A key every 40ms for a minute: like holding a key down and writing on.
  for (let elapsed = 0; elapsed < 60_000; elapsed += 40) { player.keyDown({ code: 'KeyA', key: 'a', repeat: elapsed > 0 }); tick(40); }
  assert.equal(player.state, 'writing');
  assert.deepEqual(calls.filter(call => call.startsWith('write')), ['write'], 'one pick-up; later keys never restart it');
  assert.deepEqual(states, ['writing']);
});

test('She puts the pen down only after five quiet seconds, and each key restarts that wait', t => {
  const { player, calls, tick } = makePlayer(t);
  assert.equal(IDLE_AFTER_MS, 5000);
  player.pressKey();
  tick(4900);
  assert.equal(player.state, 'writing', 'nearly five quiet seconds is not enough');
  player.pressKey();
  tick(4900);
  assert.equal(player.state, 'writing', 'a key restarts the wait');
  tick(200);
  assert.equal(player.state, 'idle');
  assert.equal(calls.filter(call => call === 'pen down').length, 1);
});

test('A lost key-up cannot keep her writing: nothing is tracked as held, only the time of the last key', t => {
  const { player, tick } = makePlayer(t);
  player.keyDown({ code: 'KeyA', key: 'a' });
  tick(1000);
  // No key-up ever arrives (focus moved, a shortcut ate it).
  tick(IDLE_AFTER_MS);
  assert.equal(player.state, 'idle');
  assert.equal(player.keyUp({ code: 'KeyA' }), false);
});

test('A key costs only a timestamp: no timer is created or reset per keystroke', t => {
  const { player, tick } = makePlayer(t);
  player.pressKey();
  let created = 0;
  const original = globalThis.setTimeout;
  globalThis.setTimeout = (...args) => { created += 1; return original(...args); };
  try { for (let i = 0; i < 500; i += 1) { player.pressKey(); tick(5); } } finally { globalThis.setTimeout = original; }
  assert.equal(created, 0);
});

test('Pausing then writing again picks the quill back up', t => {
  const { player, calls, tick } = makePlayer(t);
  player.pressKey();
  tick(IDLE_AFTER_MS + 100);
  player.pressKey();
  assert.deepEqual(calls.filter(call => call === 'write' || call === 'pen down'), ['write', 'pen down', 'write']);
});

test('She falls asleep twenty-four seconds after the last key, and writing wakes her', t => {
  const { player, calls, states, tick } = makePlayer(t);
  assert.equal(SLEEP_AFTER_MS, 24_000);
  player.pressKey();
  tick(SLEEP_AFTER_MS - 100);
  assert.equal(player.state, 'idle', 'not asleep yet');
  tick(200);
  assert.equal(player.state, 'sleeping');
  assert.equal(calls.at(-1), 'frame 5');
  player.pressKey();
  assert.equal(player.state, 'writing');
  assert.deepEqual(states, ['writing', 'idle', 'sleeping', 'writing']);
});

test('A new page makes her look up, then she carries on writing without gaining extra writing time', t => {
  const { player, calls, tick } = makePlayer(t);
  player.pressKey();
  tick(1000);
  player.newPage();
  assert.equal(player.state, 'fetching');
  assert.equal(calls.at(-1), `gesture ${PAGE_GESTURE.length}`);
  tick(PAGE_ANIMATION_MS);
  assert.equal(player.state, 'writing');
  assert.equal(calls.at(-1), 'write (no pickup)');
  tick(IDLE_AFTER_MS - 1000 - PAGE_ANIMATION_MS + 50);
  assert.equal(player.state, 'idle', 'the five seconds still count from the last key, not from the page');
});

test('A new page while she is resting or asleep returns her to that state', t => {
  const resting = makePlayer(t);
  resting.player.newPage();
  resting.tick(PAGE_ANIMATION_MS);
  assert.equal(resting.player.state, 'idle');
  resting.player.destroy();
  t.mock.timers.reset();
  const asleep = makePlayer(t);
  asleep.tick(SLEEP_AFTER_MS + 100);
  assert.equal(asleep.player.state, 'sleeping');
  asleep.player.newPage();
  asleep.tick(PAGE_ANIMATION_MS);
  assert.equal(asleep.player.state, 'sleeping');
});

test('A key takes priority over the page gesture and resumes writing at once', t => {
  const { player, calls, tick } = makePlayer(t);
  player.pressKey();
  player.newPage();
  tick(300);
  player.pressKey();
  assert.equal(player.state, 'writing');
  assert.equal(calls.at(-1), 'write (no pickup)');
  tick(PAGE_ANIMATION_MS);
  assert.equal(player.state, 'writing', 'the old gesture timer cannot overwrite the new key');
});

test('Reduced motion never blinks', t => {
  const { calls, tick } = makePlayer(t, { reducedMotion: true });
  tick(20_000);
  assert.deepEqual(calls, ['frame 0']);
});

test('Destroying the player clears every timer and stops the driver', t => {
  const { player, calls, tick } = makePlayer(t);
  player.pressKey();
  player.newPage();
  player.destroy();
  const count = calls.length;
  tick(SLEEP_AFTER_MS * 2);
  assert.equal(calls.length, count);
  assert.equal(calls.at(-1), 'destroy');
  assert.equal(player.pressKey(), false);
});

test('The writing is one continuous, never-repeating walk over her quill frames, following her rhythm', () => {
  const rhythm = [3, 4, 5, 4, 3, 4, 5, 6];
  const a = buildWritingTimeline({ frames: rhythm, frameMs: 115, random: mulberry32(1) });
  const b = buildWritingTimeline({ frames: rhythm, frameMs: 115, random: mulberry32(2) });
  const frames = a.steps.map(step => step.frame);
  assert.ok(a.durationMs >= 45_000 && frames.length > 250, 'about 45 seconds of unbroken writing per session');
  assert.ok(frames.every((frame, index) => index === 0 || frame !== frames[index - 1]), 'a change at every step, so she is always moving');
  assert.deepEqual([...new Set(frames)].sort(), [3, 4, 5, 6], 'only her own writing frames, all of them');
  const share = frame => frames.filter(value => value === frame).length / frames.length;
  assert.ok(share(4) > share(3) && share(4) > share(6), 'her most-listed frame is the most common');
  assert.ok(share(6) > 0.02 && share(6) < 0.2, 'the happy flourish is rare, not constant');
  assert.notDeepEqual(frames.slice(0, 80), b.steps.slice(0, 80).map(step => step.frame), 'each writing session differs');
  const runs = new Set(); let total = 0;
  for (let i = 0; i + 10 <= frames.length; i += 1) { runs.add(frames.slice(i, i + 10).join('')); total += 1; }
  assert.ok(runs.size / total > 0.3, `runs of ten frames repeat too often (${runs.size}/${total})`);
  const holds = a.steps.map(step => step.hold);
  assert.ok(Math.max(...holds) > Math.min(...holds) * 2, 'frames are held for varying lengths');
});

test('The timeline becomes hard-stepped keyframes that loop seamlessly', () => {
  const timeline = buildWritingTimeline({ frames: [2, 3, 4], frameMs: 150, totalMs: 3000, random: mulberry32(5) });
  const keyframes = timelineKeyframes(timeline, 9);
  assert.equal(keyframes.length, timeline.steps.length + 1);
  assert.equal(keyframes[0].offset, 0);
  assert.equal(keyframes.at(-1).offset, 1);
  assert.equal(keyframes.at(-1).transform, keyframes[0].transform, 'no jump when the loop restarts');
  assert.ok(keyframes.slice(0, -1).every(frame => frame.easing === 'steps(1, end)'), 'frames jump, never blend');
  assert.ok(keyframes.every((frame, index) => index === 0 || frame.offset > keyframes[index - 1].offset));
});

test('Every cat writes with quill-on-paper frames, not her sleepy, happy or resting poses', async () => {
  const catalogue = await read('src/components/littleScribeCats.js');
  for (const [, id, idle, sleep, pickup, writing] of catalogue.matchAll(/id: '([a-z]+)'[^\n]*?idleFrame: (\d+), blinkFrame: \d+, sleepFrame: (\d+), pickupFrames: \[([^\]]*)\], writingFrames: \[([^\]]*)\]/g)) {
    const list = text => text.split(',').map(value => Number(value.trim())).filter(value => !Number.isNaN(value));
    const rhythm = list(writing);
    assert.ok(new Set(rhythm).size >= 3, `${id} needs at least three distinct writing frames`);
    assert.ok(!rhythm.includes(Number(idle)) && !rhythm.includes(Number(sleep)), `${id} must not write with its resting or sleeping pose`);
    assert.ok(!list(pickup).some(frame => rhythm.includes(frame)), `${id} pickup frames are not part of the loop`);
  }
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
    assert.ok(new Set(writingFrames).size >= 3, `${id} needs at least three distinct writing poses (repeats only weight how often one is chosen)`);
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

test('The Scribe plays compositor frames in a sliding strip, with no overlay over her own paper', async () => {
  const [scribe, driver, player, css, editor] = await Promise.all([
    read('src/components/LittleScribe.jsx'),
    read('src/components/littleScribeDriver.js'),
    read('src/components/littleScribePlayer.js'),
    read('src/styles-polish.css'),
    read('src/components/ManuscriptEditor.jsx')
  ]);
  assert.ok(scribe.includes('className="little-scribe-sprite"') && scribe.includes('className="little-scribe-strip"'));
  assert.ok(scribe.includes('className="little-scribe-room"') && scribe.includes('little-scribe-painting') && scribe.includes('little-scribe-fireplace'));
  assert.ok(driver.includes('strip.animate('), 'frames are Web Animations (compositor), not main-thread timers');
  assert.equal(/setInterval|requestAnimationFrame|setTimeout/.test(driver + scribe), false);
  assert.equal(/little-scribe-paper|has-paper|paperToken|static-desk|clip-path:inset/.test(scribe + css), false, 'nothing is drawn over or cut out of her own desk');
  assert.ok(player.includes('IDLE_AFTER_MS = 5_000') && player.includes('SLEEP_AFTER_MS = 24_000'));
  assert.ok(css.includes('.little-scribe-strip {') && css.includes('will-change:transform'));
  assert.ok(css.includes('.little-scribe-room {') && css.includes('@keyframes little-scribe-fire-flicker'));
  assert.ok(css.includes('transform:none!important'), 'the desk and figure never transform');
  assert.ok(editor.includes("root.addEventListener('keydown', onKeyDown, true)") && editor.includes('if (isScribeKeyInput(event)) scribeRef.current?.pressKey()'));
  assert.ok(editor.includes("root.addEventListener('paste', onPaste, true)") && editor.includes("root.addEventListener('drop', onPaste, true)"));
  assert.equal(editor.includes("'keyup'"), false, 'no key-up bookkeeping that could get stuck');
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

