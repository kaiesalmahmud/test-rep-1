import test from 'node:test';
import assert from 'node:assert/strict';
import { nameTowns } from '../site/js/towns.js';

// Answers are remembered, so every test uses its own places.
const town = (name, size, lon, lat) => ({ properties: { name, osm_value: size }, geometry: { coordinates: [lon, lat] } });
const answer = (...features) => ({ ok: true, json: async () => ({ features }) });
const collect = async (points, fetchFn, isWanted) => {
  const names = [];
  await nameTowns(points, (point, name) => names.push([point.lat, name]), isWanted, fetchFn);
  return names;
};

test('prefers a bigger town when it is close enough', async () => {
  const near = town('Smallville', 'village', 0.02, 1);
  const fetchFn = async () => answer(near, town('Bigtown', 'city', 0.08, 1), town('Some District', 'suburb', 0, 1));
  assert.deepEqual(await collect([{ lat: 1, lon: 0 }], fetchFn), [[1, 'Bigtown']]);
  assert.deepEqual(await collect([{ lat: 1, lon: 0.001 }], async () => answer(near, town('Faraway', 'city', 0.25, 1))), [[1, 'Smallville']]);
});

test('looks up one at a time, and never the same place twice', async () => {
  let open = 0;
  let asked = 0;
  const fetchFn = async () => {
    open += 1;
    asked += 1;
    assert.equal(open, 1);
    await new Promise((resolve) => setTimeout(resolve, 5));
    open -= 1;
    return answer(town('Waco', 'city', 0, 10));
  };
  const points = [{ lat: 10, lon: 0 }, { lat: 11, lon: 0 }, { lat: 10, lon: 0 }];
  assert.deepEqual(await collect(points, fetchFn), [[10, 'Waco'], [11, 'Waco'], [10, 'Waco']]);
  assert.equal(asked, 2);
});

test('asks Photon for towns around the point', async () => {
  let asked;
  await collect([{ lat: 31.54932, lon: -97.14667 }], async (url) => {
    asked = new URL(url);
    return answer();
  });
  assert.equal(asked.origin + asked.pathname, 'https://photon.komoot.io/reverse');
  assert.deepEqual(Object.fromEntries(asked.searchParams), { lat: '31.549', lon: '-97.147', layer: 'city', radius: '50', limit: '10', lang: 'en' });
});

test('waits for the lookup of an earlier trip before starting the next', async () => {
  let open = 0;
  let wanted = true;
  const fetchFn = async () => {
    open += 1;
    assert.equal(open, 1);
    await new Promise((resolve) => setTimeout(resolve, 5));
    open -= 1;
    return answer(town('Waco', 'city', 0, 61));
  };
  const first = collect([{ lat: 60, lon: 0 }, { lat: 61, lon: 0 }], fetchFn, () => wanted);
  const second = collect([{ lat: 62, lon: 0 }], fetchFn);
  await new Promise((resolve) => setTimeout(resolve, 1));
  wanted = false;
  assert.deepEqual([await first, await second], [[], [[62, 'Waco']]]);
});

test('skips failed lookups and empty areas, and carries on', async () => {
  const offline = async () => { throw new TypeError('offline'); };
  const refused = async () => ({ ok: false });
  const answers = [offline, refused, async () => answer(), refused, offline, async () => answer(town('Waco', 'city', 0, 25))];
  const points = [20, 21, 22, 23, 24, 25].map((lat) => ({ lat, lon: 0 }));
  assert.deepEqual(await collect(points, () => answers.shift()()), [[25, 'Waco']]);
});

test('gives up when the service is down', async () => {
  let asked = 0;
  const points = Array.from({ length: 10 }, (_, i) => ({ lat: 30 + i, lon: 0 }));
  assert.deepEqual(await collect(points, async () => { asked += 1; return { ok: false }; }), []);
  assert.equal(asked, 3);
});

test('stops when the trip is no longer shown', async () => {
  let wanted = true;
  let asked = 0;
  const fetchFn = async () => {
    asked += 1;
    wanted = false;
    return answer(town('Waco', 'city', 0, 50));
  };
  assert.deepEqual(await collect([{ lat: 50, lon: 0 }, { lat: 51, lon: 0 }], fetchFn, () => wanted), []);
  assert.equal(asked, 1);
});
