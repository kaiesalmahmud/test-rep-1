import test from 'node:test';
import assert from 'node:assert/strict';
import { expandShortLink } from '../site/js/short-link.js';
import { LinkError } from '../site/js/link.js';

const helper = 'https://helper.example/';
const full = 'https://www.google.com/maps/dir/Austin/Waco/';

test('asks the helper for the full link, also from shared text', async () => {
  const sent = [];
  const fetchFn = async (url, options) => {
    sent.push([url, options.method, options.body]);
    return new Response(full);
  };
  for (const text of ['https://maps.app.goo.gl/Ab_c-1', 'My trip https://maps.app.goo.gl/Ab_c-1?g_st=ic', ' maps.app.goo.gl/Ab_c-1 ']) {
    assert.equal(await expandShortLink(text, helper, fetchFn), full);
  }
  assert.deepEqual(sent, Array(3).fill([helper, 'POST', 'https://maps.app.goo.gl/Ab_c-1']));
});

test('sends nothing for a full link, or without a helper', async () => {
  const fetchFn = () => assert.fail('nothing should be sent');
  assert.equal(await expandShortLink(full, helper, fetchFn), full);
  assert.equal(await expandShortLink('https://maps.app.goo.gl/abc', '', fetchFn), 'https://maps.app.goo.gl/abc');
});

test('explains what to do when the helper fails', async () => {
  const failures = [async () => new Response('no', { status: 502 }), async () => { throw new TypeError('offline'); }];
  for (const fetchFn of failures) {
    await assert.rejects(expandShortLink('https://maps.app.goo.gl/abc', helper, fetchFn), (error) => error instanceof LinkError && /copy the full address/.test(error.message));
  }
});
