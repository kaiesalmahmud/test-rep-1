import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { readShareLink } from '../site/js/share.js';
import { parseDirectionsLink } from '../site/js/link.js';
import { nameTrip } from '../site/js/stops.js';

test('every sample trip is a drive between known positions, with its own name', async () => {
  const page = await readFile(new URL('../site/index.html', import.meta.url), 'utf8');
  const [samples] = page.match(/<p id="samples">.*?<\/p>/s);
  const links = [...samples.matchAll(/<a href="([^"]*)">(.*?)<\/a>/g)].map(([all, hash, name]) => [all, hash, name.replace(/<\/?b>/g, '')]);
  assert.equal(links.length, 3);
  for (const [, hash, name] of links) {
    const shared = readShareLink(hash);
    // Without a time, it leaves now.
    assert.equal(shared.leave, undefined);
    const { stops, mode } = parseDirectionsLink(shared.link);
    assert.equal(nameTrip(stops, true), name);
    assert.equal(mode, 'driving');
    // The place search is only for occasional use, so a sample must not need it.
    for (const { lat, lon } of stops) assert.ok(lat > 24 && lat < 50 && lon > -125 && lon < -66, name);
  }
});
