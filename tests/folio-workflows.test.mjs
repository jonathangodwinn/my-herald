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
  assert.ok(editor.includes('requestAnimationFrame(() => requestAnimationFrame'));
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
  assert.equal(logo.toString('hex', 0, 8), '89504e470d0a1a0a', 'The public crest must be a valid PNG');
  assert.ok(app.includes("import heraldLogoUrl from '../assets/my-herald-logo.png';"));
  assert.equal((app.match(/src=\\{heraldLogoUrl\\}/g) || []).length, 3,
    'Sidebar, Crossroads welcome panel and splash must all use the bundled crest');
  assert.ok(app.includes('className="brand-mark brand-herald-mark"'));
  assert.ok(app.includes('className="banner-emblem"'));
});

test('PaginationPlus margins remain inside the physical page box', async () => {
  const styles = await read('src/styles-v08.css');
  const finalRuleAt = styles.lastIndexOf('.tiptap-content.rm-with-pagination {');
  const finalRule = styles.slice(finalRuleAt, styles.indexOf('}', finalRuleAt) + 1);
  assert.ok(finalRule.includes('width:var(--paper-page-width,794px)!important'));
  assert.ok(finalRule.includes('box-sizing:border-box!important'));
  assert.ok(finalRule.includes('var(--rm-margin-left'));
  assert.ok(finalRule.includes('var(--rm-margin-right'));
  assert.ok(!finalRule.includes('padding:0!important'));
});
