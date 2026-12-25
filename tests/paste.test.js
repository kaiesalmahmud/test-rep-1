import test from 'node:test';
import assert from 'node:assert/strict';
import { readClipboard } from '../site/js/paste.js';

const LINK = 'https://maps.app.goo.gl/example';
const item = (content) => ({
  types: Object.keys(content),
  getType: async (type) => new Blob([content[type]]),
});
// Asking a second time, in either way, would ask for permission again.
const clipboard = (...items) => {
  let asked = false;
  const ask = () => {
    assert.ok(!asked, 'asked twice');
    asked = true;
  };
  return {
    read: async () => (ask(), items.map(item)),
    readText: async () => (ask(), ''),
  };
};

test('reads a link that was copied as a link', async () => {
  assert.equal(await readClipboard(clipboard({ 'text/uri-list': LINK })), LINK);
});

test('reads a link that was copied as text', async () => {
  assert.equal(await readClipboard(clipboard({ 'text/plain': ` ${LINK}\n` })), LINK);
});

test('finds the link among other things', async () => {
  assert.equal(await readClipboard(clipboard({ 'image/png': 'x' }, { 'text/plain': 'Macon to Savannah' }, { 'text/uri-list': LINK })), LINK);
  assert.equal(await readClipboard(clipboard({ 'text/plain': 'Macon to Savannah', 'text/uri-list': LINK })), LINK);
});

test('takes only the link out of several lines', async () => {
  assert.equal(await readClipboard(clipboard({ 'text/uri-list': `# Google Maps\r\n${LINK}\r\nhttps://example.com` })), LINK);
  assert.equal(await readClipboard(clipboard({ 'text/plain': `Macon\n${LINK}\nSavannah` })), LINK);
  assert.equal(await readClipboard({ readText: async () => `${LINK}\nMacon to Savannah` }), LINK);
  assert.equal(await readClipboard(clipboard({ 'text/plain': 'Macon\nSavannah' })), 'Macon Savannah');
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
