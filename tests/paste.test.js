import test from 'node:test';
import assert from 'node:assert/strict';
import { readClipboard } from '../site/js/paste.js';

const LINK = 'https://maps.app.goo.gl/example';
const item = (content) => ({
  types: Object.keys(content),
  getType: async (type) => new Blob([content[type]]),
});
// Like Safari, readText() has nothing to say about a copied link.
const clipboard = (...items) => {
  const calls = [];
  return {
    calls,
    read: async () => (calls.push('read'), items.map(item)),
    readText: async () => (calls.push('readText'), ''),
  };
};

test('reads a link that was copied as a link, asking once', async () => {
  const copied = clipboard({ 'text/uri-list': LINK });
  assert.equal(await readClipboard(copied), LINK);
  assert.deepEqual(copied.calls, ['read']);
});

test('reads a link that was copied as text', async () => {
  assert.equal(await readClipboard(clipboard({ 'text/plain': ` ${LINK}\n` })), LINK);
});

test('finds the link among other things', async () => {
  assert.equal(await readClipboard(clipboard({ 'image/png': 'x' }, { 'text/plain': 'Macon to Savannah' }, { 'text/uri-list': LINK })), LINK);
  assert.equal(await readClipboard(clipboard({ 'text/plain': 'Macon to Savannah', 'text/uri-list': LINK })), LINK);
});

test('gives back other text, or nothing', async () => {
  assert.equal(await readClipboard(clipboard({ 'text/plain': 'www.google.com/maps/dir/a/b' })), 'www.google.com/maps/dir/a/b');
  assert.equal(await readClipboard(clipboard({ 'image/png': 'x' })), '');
  assert.equal(await readClipboard(clipboard()), '');
});

test('uses readText where that is all there is', async () => {
  assert.equal(await readClipboard({ readText: async () => ` ${LINK} ` }), LINK);
});

test('passes on a refusal', async () => {
  await assert.rejects(readClipboard({ read: async () => { throw new Error('no'); } }), /no/);
});
