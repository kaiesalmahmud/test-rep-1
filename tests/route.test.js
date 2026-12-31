import test from 'node:test';
import assert from 'node:assert/strict';
import { locateStops, getRoute, getRoutes, timePoints, samplePoints, headingFrom } from '../site/js/route.js';

const answer = (body, ok = true) => async () => ({ ok, json: async () => body });
const line = [[0, 0], [1, 0], [2, 0]];

test('uses the time of each piece of road', () => {
  const points = timePoints(line, [100, 300], { duration: 400, distance: 2000 });
  assert.deepEqual(points.map((point) => Math.round(point.time)), [0, 100, 400]);
  assert.deepEqual(points.map((point) => Math.round(point.distance)), [0, 1000, 2000]);
});

test('assumes a steady speed when times do not match the line', () => {
  const points = timePoints(line, [], { duration: 400, distance: 2000 });
  assert.deepEqual(points.map((point) => Math.round(point.time)), [0, 200, 400]);
});

const drive = (hours) => Array.from({ length: hours * 60 + 1 }, (_, i) => ({ lat: 0, lon: i / 60, time: i * 60, distance: i }));

test('samples every half hour, with the start and the end', () => {
  assert.deepEqual(samplePoints(drive(2), 7200).map((point) => point.time), [0, 1800, 3600, 5400, 7200]);
});

test('keeps long trips to 24 points and short trips to two', () => {
  assert.equal(samplePoints(drive(40), 40 * 3600).length, 24);
  assert.equal(samplePoints(drive(1).slice(0, 6), 300).length, 2);
});

test('places the points at even times on a long straight road', () => {
  // Two hours without a corner, then one with.
  const corners = [[0, 0], [0, 2], [1, 2]].map(([lat, lon], i) => ({ lat, lon, time: [0, 7200, 10800][i], distance: [0, 200, 300][i] }));
  const samples = samplePoints(corners, 10800);
  assert.deepEqual(samples.map(({ time }) => time), [0, 1800, 3600, 5400, 7200, 9000, 10800]);
  assert.deepEqual(samples.map(({ lat, lon }) => [lat, lon]), [[0, 0], [0, 0.5], [0, 1], [0, 1.5], [0, 2], [0.5, 2], [1, 2]]);
  assert.deepEqual(samples.map(({ distance }) => distance), [0, 50, 100, 150, 200, 250, 300]);
  assert.deepEqual([samples[1], samples[5]].map(({ heading }) => Math.round(heading)), [90, 0]);
  const long = samplePoints([corners[0], { ...corners[2], time: 40 * 3600 }], 40 * 3600);
  assert.equal(new Set(long.map(({ lat, lon }) => `${lat} ${lon}`)).size, 24);
  // The last corner can be a moment off from the time that the service gives.
  assert.deepEqual([samplePoints(corners, 10801).at(-1).lat, samplePoints(corners, 10801).length], [1, 8]);
});

test('looks up only stops without a position', async () => {
  const asked = [];
  const fetchFn = async (url) => {
    asked.push(url);
    return { ok: true, json: async () => ({ features: [{ geometry: { coordinates: [-97, 31] } }] }) };
  };
  const stops = await locateStops([{ name: 'A', lat: 1, lon: 2 }, { name: 'Waco & co' }], fetchFn);
  assert.deepEqual(stops, [{ name: 'A', lat: 1, lon: 2 }, { name: 'Waco & co', lat: 31, lon: -97 }]);
  assert.equal(asked.length, 1);
  assert.match(asked[0], /q=Waco%20%26%20co$/);
});

test('says which place was not found, and when there is no road', async () => {
  await assert.rejects(locateStops([{ name: 'Nowhere' }], answer({ features: [] })), /“Nowhere”/);
  await assert.rejects(getRoute([{ lat: 0, lon: 0 }, { lat: 1, lon: 1 }], answer({ code: 'NoRoute' }, false)), /no driving route/);
});

// Valhalla's way of writing a line: differences in millionths of a degree.
function encode(points) {
  let last = [0, 0];
  let text = '';
  for (const point of points) {
    const now = point.map((degrees) => Math.round(degrees * 1e6));
    for (const i of [0, 1]) {
      let value = now[i] - last[i];
      value = value < 0 ? ~(value << 1) : value << 1;
      while (value >= 32) {
        text += String.fromCharCode((32 | (value & 31)) + 63);
        value >>>= 5;
      }
      text += String.fromCharCode(value + 63);
    }
    last = now;
  }
  return text;
}

const move = (begin, end, time, length, ...names) => ({ begin_shape_index: begin, end_shape_index: end, time, length, street_names: names });
const tripOf = (legs, summary) => ({ trip: { legs, summary: { has_toll: false, ...summary } } });
const ends = [{ lat: 30, lon: -90 }, { lat: 30, lon: -88 }];
// Two equal pieces of road, the second three times as slow.
const eastward = { shape: encode([[30, -90], [30, -89], [30, -88]]), maneuvers: [move(0, 1, 100, 96, 'I 16 East'), move(1, 2, 300, 97, 'I 95 South', 'US 1'), move(2, 2, 0, 0)] };

test('offers each route with its roads, tolls and times', async () => {
  let asked;
  const other = tripOf([{ ...eastward, maneuvers: [move(0, 2, 500, 200, 'US 84')] }], { length: 200, time: 500, has_toll: true });
  const routes = await getRoutes(ends, ['tolls'], async (url) => {
    asked = new URL(url);
    return { ok: true, json: async () => ({ ...tripOf([eastward], { length: 193, time: 400 }), alternates: [other] }) };
  });
  const question = JSON.parse(asked.searchParams.get('json'));
  assert.deepEqual(question.locations, ends);
  assert.deepEqual(question.costing_options, { auto: { use_tolls: 0 } });
  assert.equal(question.alternates, 2);
  assert.deepEqual(routes.map(({ points, via, ...route }) => route), [
    { name: 'I-16 and I-95', distance: 193000, duration: 400, tolls: false, unavoided: [] },
    { name: 'US 84', distance: 200000, duration: 500, tolls: true, unavoided: ['tolls'] },
  ]);
  assert.deepEqual(routes[0].points.map(({ lat, lon, time }) => [lat, lon, Math.round(time)]), [[30, -90, 0], [30, -89, 100], [30, -88, 400]]);
});

test('joins the parts of a trip with stops on the way', async () => {
  const second = { shape: encode([[30, -88], [31, -88]]), maneuvers: [move(0, 1, 200, 111, 'I 65 North')] };
  const routes = await getRoutes([...ends, { lat: 31, lon: -88 }], [], answer(tripOf([eastward, second], { length: 304, time: 600 })));
  assert.equal(routes.length, 1);
  assert.deepEqual(routes[0].points.map(({ lat, lon, time }) => [lat, lon, Math.round(time)]), [[30, -90, 0], [30, -89, 100], [30, -88, 400], [31, -88, 600]]);
  assert.deepEqual(routes[0].via, [routes[0].points[2]]);
});

test('asks to avoid highways, and says when a route still uses them', async () => {
  let asked;
  const fetchFn = async (url) => {
    asked = JSON.parse(new URL(url).searchParams.get('json'));
    return { ok: true, json: async () => tripOf([eastward], { length: 193, time: 400, has_highway: true }) };
  };
  assert.deepEqual((await getRoutes(ends, ['highways', 'tolls'], fetchFn))[0].unavoided, ['highways']);
  assert.deepEqual(asked.costing_options, { auto: { use_highways: 0, use_tolls: 0 } });
  assert.deepEqual((await getRoutes(ends, [], fetchFn))[0].unavoided, []);
});

test('finds the stops on the way with the other service too', async () => {
  const legs = [{ duration: 100, annotation: { duration: [100] } }, { duration: 300, annotation: { duration: [300] } }];
  const osrm = { code: 'Ok', routes: [{ distance: 2000, duration: 400, geometry: { coordinates: line }, legs }] };
  const { via, points } = await getRoute(ends, async () => ({ json: async () => osrm }));
  assert.deepEqual(via, [points[1]]);
});

test('falls back to the other service, and says what was not avoided', async () => {
  const osrm = { code: 'Ok', routes: [{ distance: 2000, duration: 400, geometry: { coordinates: line }, legs: [{ annotation: { duration: [100, 300] } }] }] };
  const failures = [
    async () => ({ ok: false, json: async () => ({ error_code: 154 }) }),
    async () => ({ ok: false, json: async () => { throw new SyntaxError('a web page'); } }),
    async () => { throw new TypeError('offline'); },
  ];
  for (const failure of failures) {
    const fetchFn = async (url) => (url.includes('valhalla') ? failure() : { ok: true, json: async () => osrm });
    for (const avoid of [[], ['tolls']]) {
      const routes = await getRoutes(ends, avoid, fetchFn);
      assert.deepEqual(routes[0].unavoided, avoid);
      assert.deepEqual(routes.map((route) => [route.name, route.distance, route.points.length]), [['', 2000, 3]]);
    }
  }
});

test('knows which way the road runs, bends aside', () => {
  const from = { lat: 0, lon: 0 };
  assert.deepEqual([[1, 0], [0, 1], [-1, 0], [0, -1]].map(([lat, lon]) => Math.round(headingFrom(from, { lat, lon }))), [0, 90, 180, -90]);
  // East all the way, but for a short bend to the north at the middle.
  const points = [[0, 0], [0, 0.9], [0.01, 0.9], [0.01, 1.8]].map(([lat, lon], i) => ({ lat, lon, time: [0, 1790, 1810, 3600][i], distance: 0 }));
  for (const { heading } of samplePoints(points, 3600)) assert.ok(Math.abs(heading - 90) < 2, `${heading}`);
});

test('stays on the road where east meets west', () => {
  for (const [from, to] of [[179, -179], [-179, 179]]) {
    const points = [from, to].map((lon, i) => ({ lat: 0, lon, time: i * 7200, distance: i * 222000 }));
    const found = samplePoints(points, 7200);
    assert.deepEqual(found.map(({ lon }) => Math.abs(lon)), [179, 179.5, 180, 179.5, 179]);
    assert.deepEqual([found[1].lon, found[3].lon].map(Math.sign), [Math.sign(from), Math.sign(to)]);
  }
});
