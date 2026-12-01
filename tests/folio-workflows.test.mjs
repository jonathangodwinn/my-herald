import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const read = path => readFile(new URL(path, root), 'utf8');

test('manual folio insertion creates a page-break node and a fresh paragraph at the caret', async () => {
  const editor = await read('src/components/ManuscriptEditor.jsx');
  assert.ok(editor.includes('editor.commands.insertContentAt'));
  assert.ok(editor.includes("{ type: 'pageBreak', attrs: { fill } }"));
  assert.ok(editor.includes("{ type: 'paragraph' }"));
  // New page settles on the pagination result in one pass instead of a fixed double-frame timer.
  assert.ok(editor.includes('function settleNewFolio('));
  assert.ok(editor.includes('settleNewFolio(oldPage + 1, pagesBefore + 1)'));
});

test('page-turn effect is mounted in the editor and has an animated visual surface', async () => {
  const [editor, styles] = await Promise.all([
    read('src/components/ManuscriptEditor.jsx'),
    read('src/styles-v08.css')
  ]);
  assert.ok(editor.includes('page-turn-overlay'));
  assert.ok(editor.includes('page-turn-sheet'));
  assert.ok(styles.includes('@keyframes leaf-turn-forward'));
  assert.ok(styles.includes('@keyframes leaf-turn-backward'));
  assert.ok(styles.includes('position:sticky!important;'));
  assert.ok(styles.includes('height:min(var(--paper-page-height,1123px),78vh)'));
});

test('writing area owns the scrollport and uses the richly styled folio', async () => {
  const styles = await read('src/styles-v08.css');
  assert.ok(styles.includes('.main-scroll:has(.document-workspace)'));
  assert.ok(styles.includes('.paper-stage'));
  assert.ok(styles.includes('.tiptap-content.rm-with-pagination'));
  assert.ok(styles.includes('repeating-linear-gradient(0deg'));
});

test('Herald crest points to the committed PNG in all three branded locations', async () => {
  const app = await read('src/App.jsx');
  const logo = await readFile(new URL('assets/my-herald-logo.png', root));
  assert.equal(logo.toString('hex', 0, 8), '89504e470d0a1a0a', 'The bundled crest must be a valid PNG');
  assert.ok(app.includes("import heraldLogoUrl from '../assets/my-herald-logo.png';"));
  assert.equal(app.split('src={heraldLogoUrl}').length - 1, 3,
    'Sidebar, Crossroads welcome panel and splash must all use the bundled crest');
  assert.ok(app.includes('className="brand-mark brand-herald-mark"'));
  assert.ok(app.includes('className="banner-emblem"'));
});

test('PaginationPlus margins remain inside the physical page box', async () => {
  const styles = await read('src/styles-v08.css');
  const widthAt = styles.lastIndexOf('width:var(--paper-page-width,794px)!important;');
  const geometryStart = styles.lastIndexOf('.tiptap-content.rm-with-pagination {', widthAt);
  assert.ok(widthAt >= 0 && geometryStart >= 0, 'The paginated editor must have an explicit physical page box');
  const geometryEnd = styles.indexOf('}', geometryStart);
  const geometryRule = styles.slice(geometryStart, geometryEnd + 1);
  assert.ok(geometryEnd > widthAt, 'The page geometry rule must be complete');
  assert.ok(geometryRule.includes('box-sizing:border-box!important'));
  assert.ok(geometryRule.includes('var(--rm-margin-left'));
  assert.ok(geometryRule.includes('var(--rm-margin-right'));
});

test('the manuscript has explicit readable typography and responsive paper treatment', async () => {
  const styles = await read('src/styles-v08.css');
  assert.ok(styles.includes('font-size:var(--paper-size,13pt)!important'));
  assert.ok(styles.includes('line-height:var(--paper-line,1.6)!important'));
  assert.ok(styles.includes(':root[data-theme="moonlit"] .tiptap-content.rm-with-pagination'));
  assert.ok(styles.includes(':root[data-theme="forest"] .tiptap-content.rm-with-pagination'));
  assert.ok(styles.includes(':root[data-theme="burgundy"] .tiptap-content.rm-with-pagination'));
  assert.ok(styles.includes('mix-blend-mode:screen!important'));
  assert.ok(styles.includes('mask-image:radial-gradient(ellipse at center'));
});

test('Crossroads title keeps only the word "the" centered between its left-aligned lines', async () => {
  const app = await read('src/App.jsx');
  const styles = await read('src/styles-v08.css');
  assert.ok(app.includes('className="banner-title-article">the</span>'));
  assert.ok(app.includes('className="banner-title-name">Scriptorium.</span>'));
  assert.ok(styles.includes('.banner-title-article'));
  assert.ok(styles.includes('justify-self:center'));
});

test('the selected folio scrolls to its writing position and supports full-page fit', async () => {
  const editor = await read('src/components/ManuscriptEditor.jsx');
  const styles = await read('src/styles-v08.css');
  assert.ok(editor.includes('function fitPageToViewport()'));
  assert.ok(editor.includes('title="Fit the entire page into the writing viewport"'));
  assert.ok(editor.includes('const caretRect = editor.view.coordsAtPos(cursor ?? editor.state.selection.from)'));
  assert.ok(editor.includes('const desiredCursorTop = stageRect.top + (paperMarginTop + 34) * zoom'));
  assert.ok(styles.includes('height:0!important'));
  assert.ok(styles.includes('min-height:0!important'));
  assert.ok(styles.includes('overflow-y:auto!important'));
});

test('each pagination marker receives its own physical parchment surface', async () => {
  const styles = await read('src/styles-v08.css');
  assert.ok(styles.includes('#pages > .rm-page-break > .page::before'));
  assert.ok(styles.includes('var(--rm-page-content-first'));
  assert.ok(styles.includes('var(--rm-page-content-general'));
  assert.ok(styles.includes('border-left:1px solid color-mix(in srgb,var(--paper-border)'));
  assert.ok(styles.includes('0 14px 34px #0005'));
  assert.ok(styles.includes('.rm-page-break:last-child .rm-pagination-gap'));
  assert.ok(styles.includes('background-image:none!important'));
});

test('the loading crest is a round masked medallion rather than an unframed square PNG', async () => {
  const styles = await read('src/styles-v08.css');
  const app = await read('src/App.jsx');
  const splashStart = styles.lastIndexOf('/* The loading crest is a medallion again');
  const splashCss = styles.slice(splashStart);
  assert.ok(app.includes('<div className="splash-mark"><img src={heraldLogoUrl}'));
  assert.ok(splashCss.includes('border-radius:50%!important'));
  assert.ok(splashCss.includes('clip-path:circle(48% at 50% 50%)'));
  assert.ok(splashCss.includes('mask-image:radial-gradient(circle at center'));
  assert.ok(splashCss.includes('.splash-mark::before'));
});
