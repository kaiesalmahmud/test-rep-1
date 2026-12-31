import test from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';

const site = new URL('../site/', import.meta.url);
const read = (path) => readFile(new URL(path, site), 'utf8');
const page = await read('index.html');
const HOME = 'https://weathermile.com/';

test('the title, the text and the description say what the app does', () => {
  assert.match(page, /<title>Weather along your driving route - Weathermile<\/title>/);
  const headings = [...page.matchAll(/<h1>(.*?)<\/h1>/gs)];
  assert.equal(headings.length, 1);
  assert.match(headings[0][1], /^Weathermile .*weather at each mile/);
  // The heading is short, so the words that people search for are in the text as well.
  const [how] = page.match(/<section id="how".*?<\/section>/s);
  for (const words of ['How to check the weather on your route', 'weather along your driving route']) assert.ok(how.includes(words), words);
  const [, description] = page.match(/<meta name="description" content="([^"]*)">/);
  // Search results cut off longer ones.
  assert.ok(description.length > 50 && description.length <= 160, `${description.length} letters`);
});

test('search engines may read every page, and the sitemap lists them all', async () => {
  const robots = await read('robots.txt');
  assert.match(robots, /^User-agent: \*\nAllow: \/\n/);
  assert.doesNotMatch(robots, /Disallow/);
  assert.match(robots, new RegExp(`^Sitemap: ${HOME}sitemap\\.xml$`, 'm'));
  const sitemap = await read('sitemap.xml');
  assert.match(sitemap, /^<\?xml version="1\.0" encoding="UTF-8"\?>\n<urlset xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9">\n(  <url><loc>[^<]*<\/loc><\/url>\n)+<\/urlset>\n$/);
  const listed = [...sitemap.matchAll(/<loc>([^<]*)<\/loc>/g)].map(([, address]) => address);
  const pages = (await readdir(site)).filter((name) => name.endsWith('.html')).map((name) => HOME + name.replace(/^index\.html$/, ''));
  assert.deepEqual(listed.sort(), pages.sort());
  for (const name of pages) assert.doesNotMatch(await read(name.slice(HOME.length) || 'index.html'), /noindex/);
});

test('a link to the site has a preview with a picture', async () => {
  const property = (name) => page.match(new RegExp(`<meta property="og:${name}" content="([^"]*)">`))?.[1];
  for (const name of ['title', 'description', 'image:alt']) assert.ok(property(name), name);
  assert.ok(property('image').startsWith(HOME), 'apps need the whole address');
  const picture = await readFile(new URL(property('image').slice(HOME.length), site));
  assert.equal(picture.toString('latin1', 0, 16), '\x89PNG\r\n\x1a\n\0\0\0\rIHDR');
  assert.equal(picture.readUInt32BE(16), Number(property('image:width')));
  assert.equal(picture.readUInt32BE(20), Number(property('image:height')));
  assert.match(page, /<meta name="twitter:card" content="summary_large_image">/);
  assert.ok(picture.length < 300_000, 'some apps leave out larger pictures');
});

test('no fixed address takes the place of the trip in a link that is passed on', () => {
  // Safari and some apps share the address named here instead of the one that is open.
  assert.doesNotMatch(page, /rel="canonical"|property="og:url"/);
});

test('names the site for search results', () => {
  const [, data] = page.match(/<script type="application\/ld\+json">(.*?)<\/script>/s);
  const { name, url, '@type': type, '@context': context } = JSON.parse(data);
  assert.deepEqual({ name, url, type, context }, { context: 'https://schema.org', name: 'Weathermile', url: HOME, type: 'WebSite' });
});
