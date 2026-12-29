import test from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { listTrips, saveTrip, updateTrip, removeTrip, snapshotOf } from '../site/js/saved.js';

const memory = (start) => {
  const kept = new Map(start ? [['trips', start]] : []);
  return { getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, value) };
};
const ids = (storage) => listTrips(storage).map(({ id }) => id);

test('keeps the newest trips first, each once', () => {
  const storage = memory();
  for (const id of ['a', 'b', 'a']) saveTrip(storage, { id });
  assert.deepEqual(ids(storage), ['a', 'b']);
  for (let i = 0; i < 12; i++) saveTrip(storage, { id: i });
  assert.deepEqual(ids(storage), [11, 10, 9, 8, 7, 6, 5, 4, 3, 2]);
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

test('has no trips where nothing can be read, and says when it cannot save', () => {
  assert.deepEqual(listTrips(null), []);
  assert.deepEqual(listTrips(memory('not JSON')), []);
  assert.deepEqual(listTrips(memory('{}')), []);
  assert.throws(() => saveTrip(null, { id: 'a' }));
});

test('keeps what shows the trip again, with a shorter line', () => {
  const points = Array.from({ length: 5000 }, (_, i) => ({ lat: 1, lon: 1, time: i, distance: i }));
  const waffles = [{ city: 'A', chosen: true }, { city: 'B' }];
  const snapshot = snapshotOf({ link: 'x', stops: [], mode: 'driving', avoid: [], pauses: [], places: ['a lot'], forecasts: [{ visibility: Infinity }], official: { alerts: [{ end: Infinity }] }, route: { name: 'I-16', points, waffles } });
  assert.ok(snapshot.route.points.length <= 601);
  assert.equal(snapshot.route.points[0].time, 0);
  assert.equal(snapshot.route.points.at(-1).time, 4999);
  assert.deepEqual(snapshot.route.waffles, [waffles[0]]);
  assert.equal(snapshot.places, undefined);
  const storage = memory();
  saveTrip(storage, { id: 'a', snapshot });
  const [{ snapshot: back }] = listTrips(storage);
  assert.deepEqual([back.forecasts[0].visibility, back.official.alerts[0].end], [Infinity, Infinity]);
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
