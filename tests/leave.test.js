import test from 'node:test';
import assert from 'node:assert/strict';
import { leaveTable, slideTimes, slideLevels, departureFor } from '../site/js/leave.js';
import { offsetAt } from '../site/js/zones.js';

const at = (text) => Date.parse(text) / 1000;

test('lists times to leave by the clock at the start, from now on', () => {
  const days = leaveTable({ now: at('2026-12-29T14:30:00Z'), offsetAt: () => -5 * 3600, rate: () => 0 });
  assert.equal(days.length, 7);
  assert.equal(days[0].start, at('2026-12-29T05:00:00Z'));
  // It is 9:30 there, so noon is the first time left.
  assert.deepEqual(days[0].times.map(({ level }) => level), [null, null, null, null, 0, 0, 0, 0]);
  assert.equal(days[0].times[4].departure, at('2026-12-29T17:00:00Z'));
  assert.equal(days[1].times[0].departure, at('2026-12-30T05:00:00Z'));
});

test('leaves out days that are over or have no forecast', () => {
  const lateEvening = at('2026-12-29T23:00:00Z');
  const days = leaveTable({ now: lateEvening, offsetAt: () => 0, rate: (departure) => (departure < at('2026-12-31T09:00:00Z') ? 2 : null) });
  assert.deepEqual(days.map(({ start }) => start), [at('2026-12-30T00:00:00Z'), at('2026-12-31T00:00:00Z')]);
  assert.deepEqual(days[1].times.map(({ level }) => level), [2, 2, 2, null, null, null, null, null]);
});

test('works back from an arrival by the clock at the end', () => {
  assert.equal(departureFor('2026-12-30T18:00', () => -6 * 3600, 4 * 3600), at('2026-12-30T20:00:00Z'));
  assert.equal(departureFor('', () => 0, 0), null);
});

test('keeps to the clock when it changes on the way', () => {
  const inNewYork = (seconds) => offsetAt('America/New_York', seconds);
  const days = leaveTable({ now: at('2027-03-13T17:00:00Z'), offsetAt: inNewYork, rate: () => 0 });
  const hours = ({ times }) => times.map(({ departure }) => new Date((departure + inNewYork(departure)) * 1000).getUTCHours());
  assert.deepEqual(hours(days[0]), [0, 3, 6, 9, 12, 15, 18, 21]);
  assert.deepEqual(hours(days[1]), [0, 3, 6, 9, 12, 15, 18, 21]);
  assert.equal(days[1].times[3].departure, at('2027-03-14T13:00:00Z'));
  // Six in the evening is 22:00 UTC after the change, and two hours of driving before.
  assert.equal(departureFor('2027-03-14T18:00', inNewYork, 7200), at('2027-03-14T20:00:00Z'));
  assert.equal(departureFor('2027-11-07T18:00', inNewYork, 7200), at('2027-11-07T21:00:00Z'));
});

test('goes on to the next time that exists where the clock skips one', () => {
  const inHavana = (seconds) => offsetAt('America/Havana', seconds);
  const [, sunday] = leaveTable({ now: at('2027-03-13T17:00:00Z'), offsetAt: inHavana, rate: () => 0 });
  assert.equal(sunday.start, at('2027-03-14T05:00:00Z'));
  assert.equal(departureFor('2027-03-14T02:30', (seconds) => offsetAt('America/New_York', seconds), 0), at('2027-03-14T07:30:00Z'));
  assert.equal(departureFor('2027-03-28T02:30', (seconds) => offsetAt('Europe/Berlin', seconds), 0), at('2027-03-28T01:30:00Z'));
});

test('slides from now over each half hour of the next day', () => {
  const now = at('2026-12-29T14:40:00Z');
  const { times, chosen } = slideTimes({ now, departure: at('2026-12-29T17:10:00Z'), offsetAt: () => -5 * 3600, rate: () => 0 });
  assert.deepEqual(times.slice(0, 3).map(({ departure }) => departure), [now, at('2026-12-29T15:00:00Z'), at('2026-12-29T15:30:00Z')]);
  assert.equal(times.at(-1).departure, at('2026-12-30T14:30:00Z'));
  assert.equal(times[chosen].departure, at('2026-12-29T17:00:00Z'));
  // By a clock that is not whole hours from others, and at once after a half hour.
  assert.equal(slideTimes({ now, departure: now, offsetAt: () => 5.75 * 3600, rate: () => 0 }).times[1].departure, at('2026-12-29T14:45:00Z'));
  assert.equal(slideTimes({ now: at('2026-12-29T15:00:00Z'), departure: now, offsetAt: () => 0, rate: () => 0 }).times[1].departure, at('2026-12-29T15:30:00Z'));
});

test('slides over the day of a later departure', () => {
  const { times, chosen } = slideTimes({ now: at('2026-12-29T14:40:00Z'), departure: at('2027-01-02T13:00:00Z'), offsetAt: () => -5 * 3600, rate: () => 0 });
  assert.equal(times[0].departure, at('2027-01-02T05:00:00Z'));
  assert.equal(times.at(-1).departure, at('2027-01-03T04:30:00Z'));
  assert.equal(times[chosen].departure, at('2027-01-02T13:00:00Z'));
});

test('ends the slider with the forecast, and starts at now for a trip under way', () => {
  const now = at('2026-12-29T14:00:00Z');
  const { times, chosen } = slideTimes({ now, departure: now - 7200, offsetAt: () => 0, rate: (departure) => (departure < now + 5400 ? 1 : null) });
  assert.equal(times.length, 3);
  assert.equal(chosen, 0);
});

test('joins the times on the slider that are as rough', () => {
  const times = [0, 0, 2, 0, 0].map((level) => ({ level }));
  assert.deepEqual(slideLevels(times), [{ level: 0, from: 0, to: 37.5 }, { level: 2, from: 37.5, to: 62.5 }, { level: 0, from: 62.5, to: 100 }]);
});
