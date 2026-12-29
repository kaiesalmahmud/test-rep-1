import test from 'node:test';
import assert from 'node:assert/strict';
import { makeShareLink, readShareLink, tripId, chooseDeparture } from '../site/js/share.js';
import { choosePlaces } from '../site/js/waffles.js';

const page = 'https://example.com/weather/';
const link = 'https://www.google.com/maps/dir/?api=1&origin=Macon%2C+GA&destination=Caf%C3%A9+%26+Co&avoid=tolls';
const trip = { link, leave: 1798200000, units: 'metric', length: 266000.4 };

test('opens the same trip that was shared', () => {
  const picks = [{ lat: 32.123456, lon: -83.5 }, { lat: 31, lon: -82.00001 }];
  const url = new URL(makeShareLink(`${page}#old`, { ...trip, from: { lat: 32.8, lon: -83.6 }, waffles: true, picks }));
  assert.equal(url.origin + url.pathname + url.search, page);
  assert.deepEqual(readShareLink(url.hash), {
    link, leave: 1798200000, length: 266000, units: 'metric', from: { lat: 32.8, lon: -83.6 }, stays: [], waffles: true,
    picks: [{ lat: 32.12346, lon: -83.5 }, { lat: 31, lon: -82.00001 }], scenic: false, scenicPicks: [],
  });
});

test('leaves out what the trip does not have', () => {
  const { hash } = new URL(makeShareLink(page, { ...trip, link: `See ${link} for the way` }));
  const read = readShareLink(hash);
  assert.deepEqual([read.link, read.from, read.waffles, read.picks], [link, undefined, false, []]);
  assert.deepEqual(readShareLink(new URL(makeShareLink(page, { ...trip, waffles: true })).hash).waffles, true);
});

test('keeps the time at each stop', () => {
  const picks = [{ lat: 32, lon: -83, stay: 45 }, { lat: 31, lon: -82 }];
  const { hash } = new URL(makeShareLink(page, { ...trip, stays: [0, 90], waffles: true, picks }));
  const read = readShareLink(hash);
  assert.deepEqual([read.stays, read.picks], [[0, 90], picks]);
  assert.deepEqual(readShareLink('#link=x&stays=5_-1_x_9999').stays, [5, undefined, undefined, undefined]);
  assert.deepEqual(readShareLink('#link=x&waffles=1,2,soon').picks, [{ lat: 1, lon: 2 }]);
});

test('keeps scenic stops apart from Waffle Houses', () => {
  const picks = [{ lat: 32, lon: -83 }];
  const scenicPicks = [{ lat: 37.2, lon: -112.9, stay: 90 }];
  const read = readShareLink(new URL(makeShareLink(page, { ...trip, waffles: true, picks, scenic: true, scenicPicks })).hash);
  assert.deepEqual([read.picks, read.scenic, read.scenicPicks], [picks, true, scenicPicks]);
  const { scenic, scenicPicks: none } = readShareLink(new URL(makeShareLink(page, { ...trip, scenic: true })).hash);
  assert.deepEqual([scenic, none], [true, []]);
});

test('ignores parts that make no sense', () => {
  for (const hash of ['', '#', '#map', '#leave=5']) assert.equal(readShareLink(hash), null);
  assert.deepEqual(readShareLink('#link=x&leave=soon&length=-4&units=miles&from=99,200&waffles=1,2_oops_95,1_%zz'), {
    link: 'x', leave: undefined, length: undefined, units: undefined, from: undefined, stays: [], waffles: true, picks: [{ lat: 1, lon: 2 }], scenic: false, scenicPicks: [],
  });
});

test('keeps the start of a shared trip for a day, but no old time from the form', () => {
  const now = 1798200030;
  const minute = 1798200000;
  const hour = 3600;
  const choose = (typed, shared) => Object.values(chooseDeparture(typed, shared, now));
  assert.deepEqual(choose(minute + hour), [minute + hour, false, false]);
  assert.deepEqual(choose(minute - 10 * hour), [minute - hour, false, false]);
  // The shared time wins, since a form cannot tell apart the hour that clocks repeat.
  assert.deepEqual(choose(minute + 2 * hour, minute + hour), [minute + hour, false, false]);
  assert.deepEqual(choose(minute - 10 * hour, minute - 10 * hour), [minute - 10 * hour, true, false]);
  assert.deepEqual(choose(minute - 25 * hour, minute - 25 * hour), [minute, false, true]);
  assert.deepEqual(choose(0, 0), [minute, false, true]);
});

test('ticks the shared stops, even if the list moved them slightly', () => {
  const places = [{ lat: 32, lon: -84 }, { lat: 32.01, lon: -84 }, { lat: 33, lon: -84 }];
  choosePlaces(places, [{ lat: 32.0002, lon: -84 }, { lat: 40, lon: -84 }]);
  assert.deepEqual(places.map(({ chosen }) => Boolean(chosen)), [true, false, false]);
});

test('knows a trip again after it was in a link', () => {
  const [text, from] = [`My trip ${link} for today`, { lat: 33.748995, lon: -84.387982 }];
  const back = readShareLink(new URL(makeShareLink(page, { ...trip, link: text, from })).hash);
  assert.equal(tripId(back.link, back.from), tripId(text, from));
  assert.notEqual(tripId(text), tripId(text, from));
});

test('keeps the time at a place that is chosen again', () => {
  const places = [{ lat: 32, lon: -83 }, { lat: 33, lon: -83 }, { lat: 34, lon: -83 }];
  choosePlaces(places, [{ lat: 32, lon: -83, stay: 0 }, { lat: 33, lon: -83 }]);
  assert.deepEqual(places.map(({ chosen, stay }) => [chosen, stay]), [[true, 0], [true, undefined], [undefined, undefined]]);
});
