import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const assetDir = path.join(root, 'assets', 'apollo');
const partNames = [
  'lyre-64.part01.b64',
  'lyre-64.part02.b64',
  'lyre-64.part03.b64',
  'lyre-64.part04.b64',
  'lyre-64.part05.b64',
  'lyre-64.part06.b64',
  'lyre-64.part07.b64'
];

const chunks = await Promise.all(partNames.map(name => readFile(path.join(assetDir, name), 'utf8')));
const encoded = chunks.join('').replace(/\s+/g, '');
if (!/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) {
  throw new Error('The Apollo animation source contains invalid base64 characters.');
}

const gif = Buffer.from(encoded, 'base64');
if (gif.toString('ascii', 0, 6) !== 'GIF89a') {
  throw new Error('The Apollo animation is not a valid GIF89a image.');
}
const width = gif.readUInt16LE(6);
const height = gif.readUInt16LE(8);
const frameControls = gif.reduce((count, value, index) =>
  count + (value === 0x21 && gif[index + 1] === 0xf9 ? 1 : 0), 0);

if (width !== 64 || height !== 64 || frameControls !== 8) {
  throw new Error(`Unexpected Apollo GIF: ${width}×${height}, ${frameControls} frames.`);
}

await writeFile(path.join(root, 'public', 'apollo-lyre.gif'), gif);
console.log(`Apollo's animated lyre is ready: ${width}×${height}, ${frameControls} frames.`);
