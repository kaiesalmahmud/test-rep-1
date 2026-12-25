import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../worker/index.js';

const env = { ALLOWED_ORIGIN: 'https://site.example' };
const full = 'https://www.google.com/maps/dir/Austin/Waco/';

// Asks the worker, with Google replaced by `google`.
async function ask(t, body, google, { origin = env.ALLOWED_ORIGIN, method = 'POST' } = {}) {
  const asked = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    asked.push([url, options.redirect]);
    return google();
  });
  const request = new Request('https://helper.example/', { method, headers: { Origin: origin }, body: method === 'POST' ? body : undefined });
  const response = await worker.fetch(request, env);
  t.mock.restoreAll();
  return { status: response.status, text: await response.text(), allowed: response.headers.get('Access-Control-Allow-Origin'), asked };
}
const leadsTo = (location) => () => new Response(null, { status: 302, headers: location ? { Location: location } : {} });

test('answers with the address a short link leads to', async (t) => {
  for (const link of ['https://maps.app.goo.gl/Ab_c-1', 'https://maps.app.goo.gl/Ab_c-1?g_st=ic']) {
    assert.deepEqual(await ask(t, link, leadsTo(full)), {
      status: 200, text: full, allowed: env.ALLOWED_ORIGIN, asked: [['https://maps.app.goo.gl/Ab_c-1', 'manual']],
    });
  }
});

test('refuses other sites, methods and links without fetching anything', async (t) => {
  const short = 'https://maps.app.goo.gl/abc';
  const cases = [
    [403, short, { origin: 'https://other.example' }],
    [405, short, { method: 'GET' }],
    [400, 'https://evil.example/abc'],
    [400, 'https://maps.app.goo.gl.evil.example/abc'],
    [400, 'https://maps.app.goo.gl@evil.example/abc'],
    [400, 'https://maps.app.goo.gl/../abc'],
    [400, `https://maps.app.goo.gl/abc ${short}`],
    [400, ''],
  ];
  for (const [status, body, options] of cases) {
    const answer = await ask(t, body, leadsTo(full), options);
    assert.equal(answer.status, status, body);
    assert.deepEqual(answer.asked, [], body);
  }
});

test('never passes on an address outside Google Maps', async (t) => {
  for (const target of ['https://evil.example/maps/dir/A/B', 'https://www.google.com/url?q=https://evil.example', 'http://www.google.com/maps/dir/A/B', 'https://www.google.com.evil.example/maps/', undefined]) {
    assert.equal((await ask(t, 'https://maps.app.goo.gl/abc', leadsTo(target))).status, 404, target);
  }
});

test('says so when Google does not answer', async (t) => {
  assert.equal((await ask(t, 'https://maps.app.goo.gl/abc', () => { throw new TypeError('down'); })).status, 502);
});
