import test from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { nameTowns, squareOf } from '../site/js/towns.js';

// Squares are remembered, so every test uses its own part of the world.
const answer = (...towns) => ({ ok: true, status: 200, json: async () => towns });
const missing = { ok: false, status: 404 };
const collect = async (points, fetchFn, isWanted) => {
  const names = [];
  await nameTowns(points, (point, name) => names.push([point.lat, name]), isWanted, fetchFn);
  return names;
};
const fromDisk = async (path) => {
  const text = await readFile(new URL(`../site/${path}`, import.meta.url), 'utf8').catch(() => null);
  return text ? { ok: true, status: 200, json: async () => JSON.parse(text) } : missing;
};

test('prefers a bigger town when it is close enough', async () => {
  const fetchFn = async () => answer([5, 5.02, 'Smallville', 5], [5, 5.04, 'Bigtown', 100], [6, 5.02, 'Hamlet', 5], [6, 5.4, 'Faraway', 100]);
  assert.deepEqual(await collect([{ lat: 5, lon: 5 }, { lat: 6, lon: 5 }], fetchFn), [[5, 'Bigtown'], [6, 'Hamlet']]);
});

test('names the city rather than the district in it', async () => {
  const fetchFn = async () => answer([35, 35, 'Old Quarter', 50], [35.03, 35.05, 'The City', 900]);
  assert.deepEqual(await collect([{ lat: 35, lon: 35 }], fetchFn), [[35, 'The City']]);
});

test('leaves out towns more than 50 km away', async () => {
  const fetchFn = async () => answer([15, 15.5, 'Too Far', 9000], [16, 15.4, 'Near Enough', 1]);
  assert.deepEqual(await collect([{ lat: 15, lon: 15 }, { lat: 16, lon: 15 }], fetchFn), [[16, 'Near Enough']]);
});

test('loads only the squares around the points, and each one once', async () => {
  const asked = [];
  const fetchFn = async (path) => { asked.push(path); return answer(); };
  await collect([{ lat: 25, lon: 25 }, { lat: 26, lon: 26 }, { lat: 25, lon: 29.9 }], fetchFn);
  await collect([{ lat: 25, lon: 25 }], fetchFn);
  assert.deepEqual(asked, ['data/towns/20_20.json', 'data/towns/20_30.json']);
});

test('finds a town across the edge of a square and across the date line', async () => {
  const lists = { 'data/towns/40_50.json': answer([45, 50.1, 'Next Door', 5]), 'data/towns/-20_-180.json': answer([-15, -179.9, 'Yesterday', 5]) };
  const fetchFn = async (path) => lists[path] ?? missing;
  assert.deepEqual(await collect([{ lat: 45, lon: 49.95 }], fetchFn), [[45, 'Next Door']]);
  assert.deepEqual(await collect([{ lat: -15, lon: 179.95 }], fetchFn), [[-15, 'Yesterday']]);
});

test('tries a square again on the next trip if it did not load', async () => {
  const point = [{ lat: 55, lon: 55 }];
  assert.deepEqual(await collect(point, async () => { throw new TypeError('offline'); }), []);
  assert.deepEqual(await collect(point, async () => ({ ok: false, status: 500 })), []);
  assert.deepEqual(await collect(point, async () => answer([55, 55, 'Found', 5])), [[55, 'Found']]);
});

test('stays silent when the trip is no longer shown', async () => {
  assert.deepEqual(await collect([{ lat: 65, lon: 65 }], async () => answer([65, 65, 'Late', 5]), () => false), []);
});

test('the list has well-known towns around the world, each in its own square', async () => {
  const points = [[31.549, -97.147], [48.857, 2.352], [-33.87, 151.21], [0, -30]].map(([lat, lon]) => ({ lat, lon }));
  assert.deepEqual((await collect(points, fromDisk)).map(([, name]) => name).sort(), ['Paris', 'Sydney', 'Waco']);
  const folder = new URL('../site/data/towns/', import.meta.url);
  for (const file of await readdir(folder)) {
    for (const [lat, lon, name, thousands] of JSON.parse(await readFile(new URL(file, folder), 'utf8'))) {
      assert.ok(`${squareOf(lat, lon)}.json` === file && name && thousands >= 1, `${name} in ${file}`);
    }
  }
});
