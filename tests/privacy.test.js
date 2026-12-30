import test from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { HELPER } from '../site/js/short-link.js';

const site = new URL('../site/', import.meta.url);
const read = (path) => readFile(new URL(path, site), 'utf8');
// Only linked to, or named in a comment or an example.
const NOT_CONTACTED = ['www.google.com', 'developers.google.com', 'maps.app.goo.gl', 'www.openstreetmap.org', 'www.ghsa.org', 'www.iihs.org'];

test('the privacy page names every service that the app contacts', async () => {
  const privacy = await read('privacy.html');
  const code = await Promise.all((await readdir(new URL('js/', site))).map((file) => read(`js/${file}`)));
  code.push(await read('sw.js'), await read('style.css'));
  const loaded = [...(await read('index.html')).matchAll(/<(?!a\s)[a-z]+\s[^>]*"(https?:\/\/[^"]+)"/g)].map(([, address]) => address);
  const hosts = new Set([...code, ...loaded].flatMap((text) => [...text.matchAll(/https?:\/\/([\w-]+(?:\.[\w-]+)+)/g)].map(([, host]) => host)));
  assert.ok(hosts.size > NOT_CONTACTED.length, 'the services are found');
  for (const host of hosts) if (!NOT_CONTACTED.includes(host)) assert.ok(privacy.includes(host === new URL(HELPER).hostname ? 'helper that we run on Cloudflare' : host), `${host} is missing from privacy.html`);
});

test('the main page links to the privacy page and warns about the forecast', async () => {
  const page = await read('index.html');
  assert.match(page, /href="privacy\.html"/);
  const [, short] = page.match(/id="caution">([^<]*)/);
  for (const part of [/can be wrong/, /not use this while driving/]) assert.match(short, part);
  const [, caution] = page.match(/id="caution-more">([^<]*)/);
  for (const part of [/can be wrong/, /miss weather between the points/, /Check road conditions before you leave/, /not use this while driving/]) assert.match(caution, part);
});
