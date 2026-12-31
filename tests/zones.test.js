import test from 'node:test';
import assert from 'node:assert/strict';
import { isFarDay, offsetAt, markZones, nameZone } from '../site/js/zones.js';

const at = (text) => Date.parse(text) / 1000;
const HOUR = 3600;

test('knows the clock of a zone on the day itself', () => {
  assert.equal(offsetAt('America/New_York', at('2027-03-14T06:59:00Z')), -5 * HOUR);
  assert.equal(offsetAt('America/New_York', at('2027-03-14T07:01:00Z')), -4 * HOUR);
  assert.equal(offsetAt('America/Phoenix', at('2027-07-01T00:00:00Z')), -7 * HOUR);
  assert.equal(offsetAt('Europe/London', at('2027-01-01T00:00:00Z')), 0);
  assert.equal(offsetAt('Asia/Kolkata', at('2027-01-01T00:00:00Z')), 5.5 * HOUR);
  assert.equal(offsetAt('Nowhere/Land', 0, 7200), 7200);
  assert.equal(offsetAt(undefined, 0, 7200), 7200);
});

const trip = () => [['America/New_York', -5], ['America/New_York', -5], ['America/Chicago', -6]].map(([zone, hours], i) => ({ lat: 33, lon: -84 - i, time: i * 1800, distance: i * 50000, arrival: at('2027-01-05T15:00:00Z') + i * 1800, zone, offset: hours * HOUR }));

test('changes the clock at the state line, where that is where it changes', () => {
  const forecasts = trip();
  const [change, ...others] = markZones(forecasts, [{ lat: 33, lon: -85.2, time: 2200, distance: 61000, from: 'Georgia', to: 'Alabama' }]);
  assert.equal(others.length, 0);
  assert.deepEqual([change.time, change.distance, change.change, change.isExact], [2200, 61000, -HOUR, true]);
  assert.deepEqual(forecasts.map(({ since }) => since), [0, 900, 2200]);
});

test('changes it halfway between two forecasts if the place is not sure', () => {
  for (const lines of [[], [{ time: 2200, distance: 61000, from: 'Georgia', to: 'Tennessee' }]]) {
    const [change] = markZones(trip(), lines);
    assert.deepEqual([change.time, change.lon, change.isExact], [2700, -85.5, false]);
  }
  assert.deepEqual(markZones(trip().slice(0, 2), []), []);
});

test('names a zone', () => {
  const [, , last] = trip();
  assert.match(nameZone(last, 'longGeneric'), /Central/);
  assert.equal(nameZone({ zone: 'Nowhere/Land', arrival: 0 }, 'short'), '');
  // An older trip has none, and the reader's own would be wrong.
  assert.equal(nameZone({ arrival: 0 }, 'short'), '');
});

test('knows which days a weekday alone would not tell, also around daylight saving', () => {
  const isFar = (now, then, zone = 'America/Chicago') => isFarDay({ arrival: at(then), offset: offsetAt(zone, at(then), -6 * HOUR), zone }, at(now));
  assert.equal(isFar('2027-01-11T15:00:00Z', '2027-01-18T05:59:00Z'), false);
  assert.equal(isFar('2027-01-11T15:00:00Z', '2027-01-18T06:00:00Z'), true);
  assert.equal(isFar('2027-01-11T15:00:00Z', '2027-01-04T15:00:00Z'), true);
  // Saturday late in the evening, and the next Saturday by the new clock.
  assert.equal(isFar('2027-03-14T05:30:00Z', '2027-03-20T15:00:00Z'), true);
  // Sunday just after midnight, and Saturday by the old clock.
  assert.equal(isFar('2027-11-07T05:30:00Z', '2027-11-13T16:00:00Z'), false);
  // An older trip does not know its zone.
  assert.equal(isFarDay({ arrival: at('2027-01-18T06:00:00Z'), offset: -6 * HOUR }, at('2027-01-11T15:00:00Z')), true);
});

test('does not put daylight saving at a state line', () => {
  const forecasts = ['2027-03-14T06:40:00Z', '2027-03-14T07:10:00Z'].map((time, i) => ({ lat: 43, lon: -73, time: i * 1800, distance: i * 50000, arrival: at(time), zone: 'America/New_York', offset: (i - 5) * HOUR }));
  const [change] = markZones(forecasts, [{ time: 900, distance: 25000, from: 'New York', to: 'Vermont' }]);
  assert.deepEqual([change.change, change.isExact], [HOUR, false]);
});

test('puts the change where the drive is, not where a stop is', () => {
  const forecasts = trip().slice(1).map((forecast, i) => ({ ...forecast, drive: forecast.time, time: forecast.time + i * 7200 }));
  const [change] = markZones(forecasts, [], [{ time: 1800.5, seconds: 7200 }]);
  assert.deepEqual([change.drive, change.time, change.distance], [2700, 9900, 75000]);
});

test('tells daylight saving from a state line that has the same time on both sides', () => {
  const made = (start) => [['America/Phoenix', -7], ['America/Denver', -6]].map(([zone, hours], i) => ({ lat: 35, lon: -109.5 + i, time: i * 1800, distance: i * 50000, arrival: at(start) + i * 1800, zone, offset: hours * HOUR }));
  const line = { time: 900, distance: 25000, from: 'Arizona', to: 'New Mexico' };
  assert.equal(markZones(made('2027-03-14T08:40:00Z'), [line])[0].isExact, false);
  assert.equal(markZones(made('2027-03-14T08:50:00Z'), [line])[0].isExact, true);
});
