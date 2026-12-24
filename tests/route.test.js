import test from 'node:test';
import assert from 'node:assert/strict';
import { locateStops, getRoute, timePoints, samplePoints } from '../site/js/route.js';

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
