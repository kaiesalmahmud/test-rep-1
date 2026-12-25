import test from 'node:test';
import assert from 'node:assert/strict';
import { makeShareLink, readShareLink } from '../site/js/share.js';
import { choosePlaces } from '../site/js/waffles.js';

const page = 'https://example.com/weather/';
const link = 'https://www.google.com/maps/dir/?api=1&origin=Macon%2C+GA&destination=Caf%C3%A9+%26+Co&avoid=tolls';
const trip = { link, leave: 1798200000, units: 'metric', length: 266000.4 };

test('opens the same trip that was shared', () => {
  const picks = [{ lat: 32.123456, lon: -83.5 }, { lat: 31, lon: -82.00001 }];
  const url = new URL(makeShareLink(`${page}#old`, { ...trip, from: { lat: 32.8, lon: -83.6 }, waffles: true, picks }));
  assert.equal(url.origin + url.pathname + url.search, page);
  assert.deepEqual(readShareLink(url.hash), {
    link, leave: 1798200000, length: 266000, units: 'metric', from: { lat: 32.8, lon: -83.6 }, waffles: true,
    picks: [{ lat: 32.12346, lon: -83.5 }, { lat: 31, lon: -82.00001 }],
  });
});

test('leaves out what the trip does not have', () => {
  const { hash } = new URL(makeShareLink(page, { ...trip, link: `See ${link} for the way` }));
  const read = readShareLink(hash);
  assert.deepEqual([read.link, read.from, read.waffles, read.picks], [link, undefined, false, []]);
  assert.deepEqual(readShareLink(new URL(makeShareLink(page, { ...trip, waffles: true })).hash).waffles, true);
});

test('ignores parts that make no sense', () => {
  for (const hash of ['', '#', '#map', '#leave=5']) assert.equal(readShareLink(hash), null);
  assert.deepEqual(readShareLink('#link=x&leave=soon&length=-4&units=miles&from=99,200&waffles=1,2_oops_95,1_%zz'), {
    link: 'x', leave: undefined, length: undefined, units: undefined, from: undefined, waffles: true, picks: [{ lat: 1, lon: 2 }],
  });
});

test('ticks the shared stops, even if the list moved them slightly', () => {
  const places = [{ lat: 32, lon: -84 }, { lat: 32.01, lon: -84 }, { lat: 33, lon: -84 }];
  choosePlaces(places, [{ lat: 32.0002, lon: -84 }, { lat: 40, lon: -84 }]);
  assert.deepEqual(places.map(({ chosen }) => Boolean(chosen)), [true, false, false]);
});
