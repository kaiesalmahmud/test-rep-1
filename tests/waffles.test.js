import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { loadWaffleHouses, placesNear, measureDetours, extraDriving, planLink } from '../site/js/waffles.js';
import { metresBetween } from '../site/js/route.js';
import { parseDirectionsLink } from '../site/js/link.js';

// A road going east, about 94 km for each degree, at 100 seconds per km.
const road = [0, 1, 2, 3].map((lon) => ({ lat: 32, lon: lon - 84, distance: lon * 94000, time: lon * 9400 }));
const place = (lon, lat = 32.01, more = {}) => ({ lat, lon: lon - 84, address: '1 Main St', city: `Town ${lon}`, state: 'GA', ...more });

test('finds places near the line between two points, in driving order', () => {
  const near = placesNear(road, [place(1.5), place(0.25), place(1, 32.2), place(-0.5), place(3.01)]);
  assert.deepEqual(near.map(({ city }) => city), ['Town 0.25', 'Town 1.5', 'Town 3.01']);
  assert.ok(Math.abs(near[1].distance - 141000) < 10);
  assert.ok(Math.abs(near[1].time - 14100) < 1);
});

const matrix = (rows) => ({ ok: true, json: async () => ({ sources_to_targets: rows.map((row) => row.map((time) => ({ time }))) }) });
const measure = async (places, fetchFn, { avoid = [], isWanted } = {}) => {
  const seen = [];
  await measureDetours(road, placesNear(road, places), avoid, (found, seconds) => seen.push([found.city, seconds]), isWanted, fetchFn, 0);
  return seen;
};

test('counts only the time a stop adds to the drive', async () => {
  let asked;
  const seen = await measure([place(1.2), place(1.3), place(1.4), place(1.5)], async (url) => {
    asked = JSON.parse(new URL(url).searchParams.get('json'));
    // From before the places, then from each place, to each place and beyond.
    return matrix([[100, 400, 500, null, 900], [0, 0, 0, 0, 1000], [0, 0, 0, 0, 740], [0, 0, 0, 0, 390], [0, 0, 0, 0, 1]]);
  }, { avoid: ['tolls'] });
  assert.deepEqual(seen, [['Town 1.2', 200], ['Town 1.3', 240], ['Town 1.4', 0], ['Town 1.5', null]]);
  assert.deepEqual(asked.sources.map(({ lon }) => lon + 84).map((lon) => Number(lon.toFixed(1))), [1, 1.2, 1.3, 1.4, 1.5]);
  assert.deepEqual(asked.targets.map(({ lon }) => lon + 84).map((lon) => Number(lon.toFixed(1))), [1.2, 1.3, 1.4, 1.5, 2]);
  assert.deepEqual(asked.costing_options, { auto: { use_tolls: 0 } });
});

test('leaves the road further back for a place that is far from it', async () => {
  let asked;
  // About 33 km to the north.
  const far = placesNear(road, [place(1.5, 32.3)], 40000);
  assert.ok(Math.abs(far[0].away - 33359) < 100);
  await measureDetours(road, far, [], () => {}, () => true, async (url) => {
    asked = JSON.parse(new URL(url).searchParams.get('json'));
    return matrix([[1, 1], [1, 1]]);
  }, 0);
  assert.deepEqual([asked.sources[0].lon, asked.targets.at(-1).lon], [-84, -81]);
});

test('asks in batches the service accepts, and carries on after one fails', async () => {
  const sizes = [];
  const answer = async (url) => {
    const { sources, targets } = JSON.parse(new URL(url).searchParams.get('json'));
    sizes.push(sources.length);
    if (sizes.length === 1) throw new TypeError('offline');
    return matrix(sources.map(() => targets.map(() => 60)));
  };
  const crowd = Array.from({ length: 11 }, (_, i) => place(0.2 + i / 100));
  const seen = await measure([...crowd, place(2.5)], answer);
  assert.deepEqual(sizes, [10, 3, 2]);
  assert.deepEqual(seen.map(([, seconds]) => seconds), [...Array(9).fill(null), 60, 60, 60]);
});

test('knows no detour when the answer has gaps', async () => {
  const gaps = [[[100, 900], [0, undefined]], [[100], [0, 1000]], [[100, 900]]];
  for (const rows of gaps) assert.deepEqual(await measure([place(1.5)], async () => matrix(rows)), [['Town 1.5', null]]);
});

test('adds up the detours that are known', () => {
  assert.deepEqual(extraDriving([{ detour: 120 }, { detour: 0 }, { detour: 200 }]), { seconds: 320, unknown: 0 });
  assert.deepEqual(extraDriving([{ detour: 120 }, { detour: null }, {}]), { seconds: 120, unknown: 2 });
  assert.deepEqual(extraDriving([{}]), { seconds: 0, unknown: 1 });
});

test('stops asking when the list is no longer shown', async () => {
  let calls = 0;
  let wanted = true;
  const seen = await measure([place(0.2), place(2.5)], async () => {
    calls += 1;
    wanted = false;
    return matrix([[1, 1], [1, 1]]);
  }, { isWanted: () => wanted });
  assert.deepEqual([calls, seen], [1, []]);
});

test('waits its turn when an earlier list is still being measured', async () => {
  const calls = [];
  let open = 0;
  const fetchFn = async () => {
    open += 1;
    calls.push([open, performance.now()]);
    await new Promise((resolve) => setTimeout(resolve, 5));
    open -= 1;
    return matrix([[1, 1], [1, 1]]);
  };
  const near = placesNear(road, [place(0.2)]);
  await Promise.all([1, 2].map(() => measureDetours(road, near, [], () => {}, () => true, fetchFn, 40)));
  assert.deepEqual(calls.map(([count]) => count), [1, 1]);
  assert.ok(calls[1][1] - calls[0][1] >= 40);
});

test('links to Google Maps with the stops in driving order', () => {
  const stops = [{ name: 'Your location', lat: 32, lon: -84 }, { name: 'Macon & Co, GA', lat: 32, lon: -83 }, { name: 'Savannah, GA', lat: 32, lon: -81 }];
  const link = planLink(stops, road, placesNear(road, [place(0.5), place(2.5)]), ['tolls', 'highways']);
  const { stops: read, avoid, mode } = parseDirectionsLink(link);
  assert.deepEqual(read.map(({ name }) => name), [
    '32,-84', 'Waffle House, 1 Main St, Town 0.5, GA', 'Macon & Co, GA', 'Waffle House, 1 Main St, Town 2.5, GA', 'Savannah, GA',
  ]);
  assert.deepEqual([avoid, mode], [['highways', 'tolls'], 'driving']);
  assert.equal(new URL(link).searchParams.get('api'), '1');
  assert.equal(new URL(planLink(stops, road, [], [])).searchParams.has('avoid'), false);
});

test('links to a scenic stop by its position, since a park has many entrances', () => {
  const stops = [{ name: 'A', lat: 32, lon: -84 }, { name: 'B', lat: 32, lon: -81 }];
  const link = planLink(stops, road, placesNear(road, [{ name: 'Big Park', lat: 32.01, lon: -82.5 }]), []);
  assert.deepEqual(parseDirectionsLink(link).stops.map(({ name }) => name), ['A', '32.01,-82.5', 'B']);
});

test('keeps the order of stops when the route doubles back', () => {
  const back = [0, 1, 2, 1, 0.01, -1].map((lon, i) => ({ lat: 32, lon: lon - 84, distance: i * 94000, time: i }));
  const stops = [[0, 'A'], [2, 'B'], [0, 'C'], [-1, 'D']].map(([lon, name]) => ({ name, lat: 32, lon: lon - 84 }));
  const link = planLink(stops, back, [place(0.5, 32, { distance: 330000 })], []);
  assert.deepEqual(parseDirectionsLink(link).stops.map(({ name }) => name), ['A', 'B', 'Waffle House, 1 Main St, Town 0.5, GA', 'C', 'D']);
});

test('ships a list of places the page can read', async () => {
  const text = await readFile(new URL('../site/data/waffle-houses.json', import.meta.url), 'utf8');
  const places = await loadWaffleHouses(async () => ({ ok: true, json: async () => JSON.parse(text) }));
  assert.ok(places.length > 1500);
  for (const { lat, lon, address, city, state, hours } of places) {
    assert.ok(lat > 24 && lat < 50 && lon > -125 && lon < -66);
    assert.ok(address && city && /^[A-Z]{2}$/.test(state) && (hours === null || hours));
  }
  // Nobody wants the same one listed twice.
  const twice = places.filter((a, i) => places.slice(i + 1).some((b) => Math.abs(a.lat - b.lat) < 0.001 && metresBetween([a.lon, a.lat], [b.lon, b.lat]) < 50));
  assert.deepEqual(twice, []);
  await assert.rejects(loadWaffleHouses(async () => ({ ok: false })), /did not load/);
});
