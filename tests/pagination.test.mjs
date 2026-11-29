import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeEditorZoom,
  calculatePageBreakSpacerHeight,
  makePageBreakSequence,
  getPageFromVerticalPosition,
  normalizePageTarget
} from '../src/lib/pagination.mjs';

test('zoom is clamped and accepts percentage or scale values', () => {
  assert.equal(normalizeEditorZoom(100), 1);
  assert.equal(normalizeEditorZoom(125), 1.25);
  assert.equal(normalizeEditorZoom(0.8), 0.8);
  assert.equal(normalizeEditorZoom(1), 1);
  assert.equal(normalizeEditorZoom(2), 2);
  assert.equal(normalizeEditorZoom(500), 2);
  assert.equal(normalizeEditorZoom(10), 0.6);
  assert.equal(normalizeEditorZoom('125'), 1.25);
  assert.equal(normalizeEditorZoom('invalid'), 1);
});

test('page-break spacer fills only the remaining visible page area', () => {
  assert.equal(calculatePageBreakSpacerHeight(100, 600, 1), 499);
  assert.equal(calculatePageBreakSpacerHeight(100, 600, 1.25), 399);
  assert.equal(calculatePageBreakSpacerHeight(600, 100, 1), 1);
});

test('page break and blank page sequences preserve trailing manuscript content', () => {
  assert.deepEqual(makePageBreakSequence({ insertBlankPage: false, hasTrailingContent: true }), ['pageBreak']);
  assert.deepEqual(makePageBreakSequence({ insertBlankPage: true, hasTrailingContent: false }), ['pageBreak']);
  assert.deepEqual(makePageBreakSequence({ insertBlankPage: true, hasTrailingContent: true }), ['pageBreak', 'paragraph', 'pageBreak']);
});

test('vertical page lookup respects boundaries and clamps to rendered page count', () => {
  const boundaries = [1000, 2000, 3000];
  assert.equal(getPageFromVerticalPosition(50, boundaries, 4), 1);
  assert.equal(getPageFromVerticalPosition(1200, boundaries, 4), 2);
  assert.equal(getPageFromVerticalPosition(2500, boundaries, 4), 3);
  assert.equal(getPageFromVerticalPosition(9999, boundaries, 3), 3);
});

test('navigation targets are always valid physical page numbers', () => {
  assert.equal(normalizePageTarget(0, 4), 1);
  assert.equal(normalizePageTarget(9, 4), 4);
  assert.equal(normalizePageTarget(2.9, 4), 2);
  assert.equal(normalizePageTarget('2', 4), 2);
});
