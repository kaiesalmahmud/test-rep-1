import test from 'node:test';
import assert from 'node:assert/strict';
import { sunAt, lightAlong } from '../site/js/sun.js';

const at = (text) => Date.parse(text) / 1000;
const isNear = (actual, expected, by) => assert.ok(Math.abs(actual - expected) <= by, `${actual} is not within ${by} of ${expected}`);

test('puts the sun where almanacs do', () => {
  // At noon on an equinox it stands over the equator, near longitude 1.9.
  isNear(sunAt({ lat: 0, lon: 1.86 }, at('2026-03-20T12:00:00Z')).height, 90, 0.5);
  // Midsummer at the tropic, midwinter noon in Denver due south.
  isNear(sunAt({ lat: 23.44, lon: 0 }, at('2026-06-21T12:02:00Z')).height, 90, 0.5);
  const denver = sunAt({ lat: 39.74, lon: -104.99 }, at('2026-12-21T18:58:00Z'));
  isNear(denver.height, 26.8, 0.3);
  isNear(denver.direction, 180, 1);
  // It rises in the east and sets in the west.
  isNear(sunAt({ lat: 0, lon: 0 }, at('2026-03-20T06:10:00Z')).direction, 90, 1);
  isNear(sunAt({ lat: 0, lon: 0 }, at('2026-03-20T18:00:00Z')).direction, 270, 1);
});

// A straight drive along the equator on an equinox: sunset is close to 18:10.
const drive = (heading, start, hours, code = 0) => {
  const points = [0, 1].map((part) => ({ lat: 0, lon: heading * part * 0.5 * hours, time: part * hours * 3600, distance: part * hours * 55000 }));
  const forecasts = [0, 1].map((part) => ({ time: points[part].time, arrival: at(start) + points[part].time, code }));
  return lightAlong(points, forecasts);
};
const minutes = ({ time }) => time / 60;

test('finds the low sun ahead, but not behind', () => {
  const west = drive(-1, '2026-03-20T16:00:00Z', 4);
  assert.equal(west.glare.length, 1);
  const [{ from, to }] = west.glare;
  // The sun drops a degree every four minutes.
  isNear(minutes(to) - minutes(from), 63, 4);
  assert.equal(drive(1, '2026-03-20T16:00:00Z', 4).glare.length, 0);
  assert.equal(drive(1, '2026-03-20T05:00:00Z', 4).glare.length, 1);
});

test('leaves out glare that clouds hide or that is over at once', () => {
  assert.equal(drive(-1, '2026-03-20T16:00:00Z', 4, 3).glare.length, 0);
  assert.equal(drive(-1, '2026-03-20T18:08:00Z', 1).glare.length, 0);
});

// Drives west for `west` minutes, then north for `north`, over and over.
const zigzag = (west, north) => {
  const points = [{ lat: 0, lon: 0, time: 0, distance: 0 }];
  while (points.at(-1).time < 3000) {
    for (const [minutes, lat, lon] of [[west, 0, -1], [north, 1, 0]]) {
      const last = points.at(-1);
      points.push({ lat: last.lat + lat * minutes / 100, lon: last.lon + lon * minutes / 100, time: last.time + minutes * 60, distance: last.distance + minutes * 1100 });
    }
  }
  const forecasts = [points[0], points.at(-1)].map(({ time }) => ({ time, arrival: at('2026-03-20T17:15:00Z') + time, code: 0 }));
  return lightAlong(points, forecasts).glare;
};

test('counts only the minutes that face the sun', () => {
  assert.equal(zigzag(1, 4).length, 0);
  assert.equal(zigzag(1, 1).length, 1);
  // Long stretches stay apart, without the road between them.
  assert.ok(zigzag(8, 6).length > 1);
  assert.ok(zigzag(8, 6).every(({ from, to }) => to.time - from.time < 9 * 60));
});

test('needs five full minutes of glare', () => {
  const lasting = (seconds) => drive(-1, '2026-03-20T17:30:00Z', seconds / 3600).glare.length;
  assert.deepEqual([240, 241, 299, 300, 400].map(lasting), [0, 0, 0, 1, 1]);
});

test('knows twilight from daylight', () => {
  const { dark, turns, startsLight } = drive(1, '2026-03-20T18:16:00Z', 0.2);
  assert.deepEqual([dark.length, turns.length, startsLight], [0, 0, false]);
});

test('finds sunset, and darkness from the end of twilight', () => {
  const { dark, turns } = drive(1, '2026-03-20T16:00:00Z', 4);
  assert.deepEqual(turns.map(({ name }) => name), ['Sunset']);
  assert.equal(dark.length, 1);
  isNear(minutes(dark[0].from) - minutes(turns[0].at), 21, 2);
  assert.equal(minutes(dark[0].to), 240);
});

test('finds sunrise after a dark start, and nothing at midday', () => {
  const morning = drive(-1, '2026-03-20T04:00:00Z', 4);
  assert.deepEqual(morning.turns.map(({ name }) => name), ['Sunrise']);
  assert.equal(minutes(morning.dark[0].from), 0);
  assert.deepEqual(drive(1, '2026-03-20T11:00:00Z', 1), { dark: [], glare: [], turns: [], startsLight: true });
});

test('has no glare while standing still', () => {
  const points = [[0, 0], [1, 60], [1, 5000]].map(([lon, time]) => ({ lat: 0, lon: -lon / 10, time, distance: lon * 11000 }));
  const forecasts = points.map(({ time }) => ({ time, arrival: at('2026-03-20T17:00:00Z') + time, code: 0 }));
  assert.equal(lightAlong(points, forecasts).glare.length, 0);
});

test('leaves out darkness that ends within the first minute', () => {
  // The first look is the last one below the limit.
  let start = at('2026-03-20T05:40:00Z');
  while (sunAt({ lat: 0, lon: 0 }, start + 60).height < -6) start += 60;
  const points = [0, 1].map((part) => ({ lat: 0, lon: 0.01 * part, time: part * 1800, distance: part * 1000 }));
  const forecasts = points.map(({ time }) => ({ time, arrival: start + time, code: 0 }));
  assert.ok(sunAt(points[0], start).height < -6);
  assert.deepEqual(lightAlong(points, forecasts).dark, []);
});
