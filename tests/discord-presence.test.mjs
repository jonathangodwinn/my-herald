import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { createWritingActivity } = require('../electron/discord-presence.cjs');

test('Discord activity describes the current writing rather than a fixed phrase', () => {
  const activity = createWritingActivity({
    active: true,
    title: 'Man and Wolf',
    docType: 'Short Story',
    project: 'Independent Writing / Short Stories',
    wordCount: 170,
    pages: 2
  }, 1764500000000, 'herald');

  assert.equal(activity.details, 'Writing Short Story: Man and Wolf');
  assert.equal(activity.state, 'Independent Writing / Short Stories · 170 words · 2 pages');
  assert.equal(activity.timestamps.start, 1764500000000);
  assert.equal(activity.assets.large_image, 'herald');
  assert.match(activity.assets.large_text, /My Herald/);
});

test('Rich Presence fields stay within Discord text limits and support a custom asset key', () => {
  const activity = createWritingActivity({
    title: 'A very long chapter title '.repeat(12),
    docType: 'Worldbuilding',
    project: 'The Mystique Crusade / Book IV / Drafts',
    wordCount: 98765,
    pages: 18
  }, Date.now(), 'My-Herald-Crest');

  assert.ok(activity.details.length <= 128);
  assert.ok(activity.state.length <= 128);
  assert.equal(activity.assets.large_image, 'my-herald-crest');
});

test('Rich Presence can omit artwork while retaining useful writing details', () => {
  const activity = createWritingActivity({
    title: 'Untitled',
    docType: 'Poetry',
    project: 'Independent Writing',
    wordCount: 0,
    pages: 1
  }, Date.now(), '');

  assert.equal(activity.details, 'Writing Poetry: Untitled');
  assert.equal(activity.state, 'Independent Writing · 0 words · 1 page');
  assert.equal('assets' in activity, false);
});
