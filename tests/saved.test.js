import test from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { listTrips, saveTrip, updateTrip, removeTrip, tripToGo, lastTrip, keepLast, dropLast, leftTrip, keepLeft, snapshotOf } from '../site/js/saved.js';

const memory = (start) => {
  const kept = new Map(start ? [['trips', start]] : []);
  return { getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, value), removeItem: (key) => kept.delete(key) };
};
const ids = (storage) => listTrips(storage).map(({ id }) => id);

test('keeps the newest trips first, each once', () => {
  const storage = memory();
  for (const id of ['a', 'b', 'a']) saveTrip(storage, { id });
  assert.deepEqual(ids(storage), ['a', 'b']);
  for (let i = 0; i < 12; i++) saveTrip(storage, { id: i });
  assert.deepEqual(ids(storage), [11, 10, 9, 8, 7, 6, 5, 4, 3, 2]);
});

test('names the trip that a new one would push out', async () => {
  const storage = memory();
  for (let i = 0; i < 9; i++) saveTrip(storage, { id: i });
  assert.equal(tripToGo(storage, 'new'), null);
  saveTrip(storage, { id: 9 });
  assert.deepEqual(tripToGo(storage, 'new'), { id: 0 });
  // One that is in the list takes no more room.
  assert.equal(tripToGo(storage, 0), null);
  assert.equal(tripToGo(null, 'new'), null);
  saveTrip(storage, { id: 0 });
  assert.deepEqual(ids(storage), [0, 9, 8, 7, 6, 5, 4, 3, 2, 1]);
  assert.match(await readFile(new URL('../site/privacy.html', import.meta.url), 'utf8'), /up to ten trips/);
});

test('keeps alerts that are still being checked as not checked', () => {
  const trip = { route: { points: [] }, official: { alerts: [], missing: 1, outside: 0, isPending: true } };
  assert.deepEqual(snapshotOf(trip, false, false).official, { alerts: [], missing: 1, outside: 0, isPending: false });
});

test('writes a trip only when it changed', () => {
  const storage = memory();
  let written = 0;
  const counting = { ...storage, setItem: (key, value) => { written += 1; storage.setItem(key, value); } };
  for (const town of ['a', 'a', 'b', 'b', 'a']) keepLast(counting, { hash: '#', town });
  assert.equal(written, 3);
  saveTrip(counting, { id: 1 });
  updateTrip(counting, { id: 1 });
  assert.equal(written, 4);
});

test('updates and removes only what is saved', () => {
  const storage = memory();
  saveTrip(storage, { id: 'a' });
  saveTrip(storage, { id: 'b' });
  updateTrip(storage, { id: 'a', name: 'new' });
  updateTrip(storage, { id: 'c' });
  assert.deepEqual(listTrips(storage), [{ id: 'b' }, { id: 'a', name: 'new' }]);
  removeTrip(storage, 'b');
  assert.deepEqual(ids(storage), ['a']);
});

test('keeps the trip on show apart from the saved ones', () => {
  const storage = memory();
  assert.equal(lastTrip(storage), null);
  keepLast(storage, { hash: '#link=a', end: Infinity });
  keepLast(storage, { hash: '#link=b', end: Infinity });
  assert.deepEqual(lastTrip(storage), { hash: '#link=b', end: Infinity });
  assert.deepEqual(listTrips(storage), []);
  assert.equal(lastTrip(null), null);
  keepLast(storage, { id: 'without a link' });
  assert.equal(lastTrip(storage), null);
});

test('keeps the trip that was left apart from the one on show', () => {
  const storage = memory();
  assert.equal(leftTrip(storage), null);
  keepLast(storage, { hash: '#link=a' });
  keepLeft(storage, { hash: '#link=a', end: Infinity });
  assert.deepEqual(leftTrip(storage), { hash: '#link=a', end: Infinity });
  dropLast(storage);
  assert.equal(lastTrip(storage), null);
  assert.deepEqual(leftTrip(storage), { hash: '#link=a', end: Infinity });
  keepLast(storage, { hash: '#link=b' });
  keepLeft(storage, null);
  assert.deepEqual(lastTrip(storage), { hash: '#link=b' });
  assert.equal(leftTrip(storage), null);
  assert.equal(leftTrip(null), null);
});

test('has no trips where nothing can be read, and says when it cannot save', () => {
  assert.deepEqual(listTrips(null), []);
  assert.deepEqual(listTrips(memory('not JSON')), []);
  assert.deepEqual(listTrips(memory('{}')), []);
  assert.throws(() => saveTrip(null, { id: 'a' }));
});

test('keeps what shows the trip again, with a shorter line', () => {
  const points = Array.from({ length: 5000 }, (_, i) => ({ lat: 1, lon: 1, time: i, distance: i }));
  const waffles = [{ city: 'A', chosen: true }, { city: 'B' }];
  const trip = { link: 'x', stops: [], mode: 'driving', avoid: [], pauses: [], fetched: 5, places: ['a lot'], forecasts: [{ visibility: Infinity }], official: { alerts: [{ end: Infinity }] }, route: { name: 'I-16', points, waffles } };
  const snapshot = snapshotOf(trip, true);
  assert.deepEqual(snapshotOf(trip, false).route.waffles, []);
  assert.ok(snapshot.route.points.length <= 601);
  assert.equal(snapshot.route.points[0].time, 0);
  assert.equal(snapshot.route.points.at(-1).time, 4999);
  assert.deepEqual(snapshot.route.waffles, [waffles[0]]);
  assert.equal(snapshot.places, undefined);
  assert.equal(snapshot.fetched, 5);
  const storage = memory();
  saveTrip(storage, { id: 'a', snapshot });
  const [{ snapshot: back }] = listTrips(storage);
  assert.deepEqual([back.forecasts[0].visibility, back.official.alerts[0].end], [Infinity, Infinity]);
});

test('keeps the chosen scenic stops of a trip, if they are on', () => {
  const scenic = [{ name: 'A', chosen: true }, { name: 'B' }];
  const trip = { route: { points: [{ time: 0 }, { time: 1 }], scenic, scenicPicks: [{}] } };
  assert.deepEqual(snapshotOf(trip, false, true).route.scenic, [scenic[0]]);
  assert.deepEqual(snapshotOf(trip, true, false).route.scenic, []);
  assert.equal(snapshotOf(trip, true, true).route.scenicPicks, undefined);
});

test('keeps every script for use without a connection', async () => {
  const site = new URL('../site/', import.meta.url);
  const worker = await readFile(new URL('sw.js', site), 'utf8');
  const names = worker.match(/\['advice'[^\]]*\]/)[0].match(/[\w-]+/g);
  assert.deepEqual(names.map((name) => `${name}.js`).sort(), (await readdir(new URL('js/', site))).sort());
});

test('has the icons that the Home Screen asks for', async () => {
  const site = new URL('../site/', import.meta.url);
  const { icons } = JSON.parse(await readFile(new URL('manifest.webmanifest', site), 'utf8'));
  for (const { src, sizes } of icons) {
    const image = await readFile(new URL(src, site));
    assert.equal(`${image.readUInt32BE(16)}x${image.readUInt32BE(20)}`, sizes);
  }
});

test('gets the newest files, and leaves map pictures alone', async () => {
  const code = await readFile(new URL('../site/sw.js', import.meta.url), 'utf8');
  const listeners = {};
  const asked = [];
  const kept = [];
  const cache = { addAll: async (requests) => { kept.push(...requests); }, put: async () => {}, match: async () => 'the copy' };
  const run = new Function('self', 'caches', 'fetch', 'Request', code);
  let isOnline = true;
  run({ registration: { scope: 'https://example.com/app/' }, skipWaiting() {}, addEventListener: (name, listener) => { listeners[name] = listener; } }, { open: async () => cache }, async (request, options) => {
    asked.push([request.url ?? request, options]);
    if (!isOnline) throw new TypeError('offline');
    return { ok: true, clone() {} };
  }, class { constructor(url, options) { Object.assign(this, { url, ...options }); } });
  let installed;
  listeners.install({ waitUntil: (promise) => { installed = promise; } });
  await installed;
  assert.ok(kept.some(({ url }) => url === 'js/app.js'));
  assert.ok(kept.every((request) => request.cache === 'no-cache'));
  const ask = (url, mode = 'cors') => {
    let answer;
    listeners.fetch({ request: { url, mode, method: 'GET' }, respondWith: (promise) => { answer = promise; } });
    return answer;
  };
  await ask('https://example.com/app/js/app.js');
  await ask('https://example.com/app/', 'navigate');
  assert.deepEqual(asked, [['https://example.com/app/js/app.js', { cache: 'no-cache' }], ['https://example.com/app/', { cache: 'no-cache', redirect: 'manual' }]]);
  for (const url of ['https://tile.openstreetmap.org/1/1/1.png', 'https://api.open-meteo.com/v1/forecast']) assert.equal(ask(url), undefined);
  isOnline = false;
  assert.equal(await ask('https://example.com/app/js/app.js'), 'the copy');
});

test('sends the browser on when the page has moved', async () => {
  const code = await readFile(new URL('../site/sw.js', import.meta.url), 'utf8');
  const listeners = {};
  const hidden = { type: 'opaqueredirect', ok: false, status: 0 };
  let canFollow = true;
  let next = { ok: true, redirected: true, url: 'https://new.example/' };
  const cache = { put: () => assert.fail('nothing is kept'), match: () => assert.fail('the copy is not used') };
  new Function('self', 'caches', 'fetch', code)({ registration: { scope: 'https://old.example/app/' }, addEventListener: (name, listener) => { listeners[name] = listener; } }, { open: async () => cache }, async (url, { redirect, cache: kept }) => {
    assert.deepEqual([url, kept], ['https://old.example/app/', 'no-cache']);
    if (redirect === 'manual') return hidden;
    if (!canFollow) throw new TypeError('not allowed');
    return next;
  });
  const ask = () => {
    let answer;
    listeners.fetch({ request: { url: 'https://old.example/app/', mode: 'navigate', method: 'GET' }, respondWith: (promise) => { answer = promise; } });
    return answer;
  };
  const { status, headers } = await ask();
  assert.deepEqual([status, headers.get('Location')], [302, 'https://new.example/']);
  next = { ok: true, redirected: false, url: 'https://old.example/app/' };
  assert.equal(await ask(), next);
  canFollow = false;
  assert.equal(await ask(), hidden);
});
