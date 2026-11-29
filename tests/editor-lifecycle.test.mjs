import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../src/components/ManuscriptEditor.jsx', import.meta.url), 'utf8');

test('editor-dependent React effects are declared after useEditor initializes', () => {
  const editorInitialization = source.indexOf('const editor = useEditor(');
  assert.notEqual(editorInitialization, -1, 'ManuscriptEditor must initialize its Tiptap editor');

  const effectPattern = /},\s*\[([^\]]*)\]\s*\);/g;
  let match;
  let checked = 0;

  while ((match = effectPattern.exec(source)) !== null) {
    const dependencies = match[1].split(',').map(value => value.trim());
    if (dependencies.includes('editor')) {
      checked += 1;
      assert.ok(
        match.index > editorInitialization,
        'An effect depending on editor was declared before the editor variable was initialized'
      );
    }
  }

  assert.ok(checked > 0, 'Expected to find at least one effect that depends on editor');
});
