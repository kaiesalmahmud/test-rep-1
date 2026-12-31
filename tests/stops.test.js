import test from 'node:test';
import assert from 'node:assert/strict';
import { isPositionOnly, nameStop, nameTrip, pausesOf, shift, shiftTime, shiftStretch, withPauses } from '../site/js/stops.js';

const point = (time) => ({ lat: 30, lon: -90 + time / 1000, time, distance: time * 30 });
const points = [0, 1000, 2000, 3000].map(point);
const stops = [{ name: 'A' }, { name: 'Lunch', stay: 30 }, { name: 'B' }];
const route = { via: [point(1500)], duration: 3000 };

test('puts the stops of the link and the added ones in driving order', () => {
  const near = { ...point(500), chosen: true, detour: 120 };
  const pauses = pausesOf(stops, route, [{ ...point(2500), chosen: false }, near, { ...point(3000), chosen: true, stay: 15 }]);
  assert.deepEqual(pauses.map(({ time, seconds, starts, ends }) => [time, seconds, starts, ends]), [
    // The usual half hour, and the way there.
    [500, 1920, 500, 2420],
    [1500, 1800, 3420, 5220],
    // One at the end still delays the arrival.
    [2999, 900, 6719, 7619],
  ]);
  assert.deepEqual(pauses.map(({ place }) => place.name ?? place.time), [500, 'Lunch', 3000]);
  assert.deepEqual(pausesOf([stops[0], { name: 'Pass by' }, stops[2]], route, []), []);
});

test('moves everything after a stop, but not the arrival there', () => {
  const pauses = pausesOf(stops, route, []);
  assert.deepEqual([0, 1500, 1501, 3000].map((time) => shiftTime(time, pauses)), [0, 1500, 3301, 4800]);
  assert.deepEqual(shift(points[2], pauses), { ...points[2], time: 3800, drive: 2000 });
});

test('stands still on the line during a stop', () => {
  const line = withPauses(points, pausesOf(stops, route, []));
  assert.deepEqual(line.map(({ time }) => time), [0, 1000, 1500, 3300, 3800, 4800]);
  assert.deepEqual([line[2].lon, line[2].distance], [line[3].lon, line[3].distance]);
  assert.equal(line[2].lon, -88.5);
  assert.deepEqual(withPauses(points, []).map(({ time }) => time), [0, 1000, 2000, 3000]);
});

test('cuts a stretch where the drive stops on it', () => {
  const parts = shiftStretch({ from: points[1], to: points[2], isSample: true }, pausesOf(stops, route, []));
  assert.deepEqual(parts.map(({ from, to, isSample }) => [from.time, to.time, isSample]), [[1000, 1500, true], [1500, 3300, true], [3300, 3800, true]]);
  assert.equal(shiftStretch({ from: points[1], to: points[1] }, []).length, 1);
});

test('calls a stop that is only a position after a town close to it', () => {
  const place = { name: '30.1234567,-90.7654321', lat: 30.1234567, lon: -90.7654321 };
  const known = { ...place, town: 'Springfield' };
  assert.ok(isPositionOnly(place));
  assert.equal(nameStop(place), '30.12, -90.77');
  assert.equal(nameTrip([known, { name: 'Shelbyville' }]), 'Near Springfield to Shelbyville');
  assert.equal(nameTrip([{ name: 'the old mill' }, known]), 'the old mill to near Springfield');
  for (const name of ['Your location', '12 Main St, 30303', '30, Main St']) assert.equal(nameStop({ name, town: 'Springfield' }), name);
});

test('names the start that someone else shared after a town close to it', () => {
  const start = { name: 'Your location', lat: 30.1234567, lon: -90.7654321, isShared: true };
  assert.ok(isPositionOnly(start));
  assert.equal(nameTrip([start, { name: 'Shelbyville' }]), 'Shared start to Shelbyville');
  assert.equal(nameTrip([{ ...start, town: 'Springfield' }, { name: 'Shelbyville' }], true), 'Near Springfield to Shelbyville');
});

test('shortens an address to its town where the names stay different', () => {
  const trip = (...names) => nameTrip(names.map((name) => ({ name })), true);
  assert.equal(trip('100 Main St, Springfield, MO 65806', 'Shelbyville, TN'), 'Springfield to Shelbyville');
  assert.equal(trip('Example Tower, 1 Front St, Toronto, ON M5V 2T6, Canada', 'Midway, KS 67501-1234, USA'), 'Toronto to Midway');
  assert.equal(trip('Springfield, MO', 'Springfield, IL'), 'Springfield, MO to Springfield, IL');
  assert.equal(trip('1 Main St, Midway, KS', '9 Oak St, Midway, KS'), '1 Main St, Midway, KS to 9 Oak St, Midway, KS');
  for (const name of ['Your location', 'The Old Mill, Example Park', '10 Example Rd, London NW1 6XE', 'KS']) assert.equal(trip(name, 'Z'), `${name} to Z`);
  assert.equal(nameTrip([{ name: '100 Main St, Springfield, MO 65806' }, { name: 'B' }]), '100 Main St, Springfield, MO 65806 to B');
});
