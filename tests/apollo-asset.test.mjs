import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const names = [
  'assets/apollo/lyre-64.part01.b64',
  'assets/apollo/lyre-64.part02.b64',
  'assets/apollo/lyre-64.part03.b64',
  'assets/apollo/lyre-64.part04.b64',
  'assets/apollo/lyre-64.part05.b64',
  'assets/apollo/lyre-64.part06.b64',
  'assets/apollo/lyre-64.part07.b64'
];

test('Apollo medallion source is a valid eight-frame animated GIF', async () => {
  const chunks = await Promise.all(names.map(name => readFile(new URL(name, root), 'utf8')));
  const gif = Buffer.from(chunks.join(''), 'base64');
  assert.equal(gif.toString('ascii', 0, 6), 'GIF89a');
  assert.equal(gif.readUInt16LE(6), 64);
  assert.equal(gif.readUInt16LE(8), 64);
  const frames = gif.reduce((count, value, index) =>
    count + (value === 0x21 && gif[index + 1] === 0xf9 ? 1 : 0), 0);
  assert.equal(frames, 8);
});
