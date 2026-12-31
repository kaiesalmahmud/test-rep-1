import test from 'node:test';
import assert from 'node:assert/strict';
import { leaveTable, slideRange, fitsSlide, closestSlide, slideLevels, slideSigns, slideTicks, goodWindows, departureFor } from '../site/js/leave.js';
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
  const range = slideRange({ now, departure: at('2026-12-29T17:10:00Z'), offsetAt: () => -5 * 3600 });
  assert.deepEqual(range.slice(0, 3), [now, at('2026-12-29T15:00:00Z'), at('2026-12-29T15:30:00Z')]);
  assert.equal(range.at(-1), at('2026-12-30T14:30:00Z'));
  // By a clock that is not whole hours from others, and right on a half hour.
  assert.equal(slideRange({ now, departure: now, offsetAt: () => 5.75 * 3600 })[1], at('2026-12-29T14:45:00Z'));
  const onHour = at('2026-12-29T15:00:00Z');
  const whole = slideRange({ now: onHour, departure: onHour, offsetAt: () => 0 });
  assert.deepEqual([whole[1], whole.at(-1)], [at('2026-12-29T15:30:00Z'), at('2026-12-30T15:00:00Z')]);
});

test('slides over the day of a later departure, also when the clock changes', () => {
  const inNewYork = (seconds) => offsetAt('America/New_York', seconds);
  const day = (now, departure) => slideRange({ now: at(now), departure: at(departure), offsetAt: inNewYork });
  const usual = day('2026-12-29T14:40:00Z', '2027-01-02T13:00:00Z');
  assert.deepEqual([usual.length, usual[0], usual.at(-1)], [48, at('2027-01-02T05:00:00Z'), at('2027-01-03T04:30:00Z')]);
  const short = day('2027-03-10T12:00:00Z', '2027-03-14T16:00:00Z');
  assert.deepEqual([short.length, short[0], short.at(-1)], [46, at('2027-03-14T05:00:00Z'), at('2027-03-15T03:30:00Z')]);
  const long = day('2027-11-03T12:00:00Z', '2027-11-07T16:00:00Z');
  assert.deepEqual([long.length, long[0], long.at(-1)], [50, at('2027-11-07T04:00:00Z'), at('2027-11-08T04:30:00Z')]);
});

test('keeps the range of the slider while a departure fits in it', () => {
  const now = at('2026-12-29T14:00:00Z');
  const tomorrow = slideRange({ now, departure: at('2026-12-30T16:00:00Z'), offsetAt: () => 0 });
  // Within a day from now, and still on the slider for tomorrow.
  assert.equal(fitsSlide(tomorrow, at('2026-12-30T08:00:00Z'), now), true);
  assert.equal(fitsSlide(tomorrow, at('2026-12-31T00:00:00Z'), now), false);
  assert.equal(fitsSlide(tomorrow, now, now), false);
  const soon = slideRange({ now, departure: now, offsetAt: () => 0 });
  assert.equal(fitsSlide(soon, now, now + 300), true);
  assert.equal(fitsSlide(soon, now + 7200, now + 3600), false);
  assert.equal(fitsSlide([], now, now), false);
});

test('puts the knob at the closest time, and at now for a trip under way', () => {
  const times = [0, 1800, 3600].map((departure) => ({ departure }));
  assert.deepEqual([-7200, 800, 1000, 9000].map((departure) => closestSlide(times, departure)), [0, 0, 1, 2]);
});

test('joins the times on the slider that are as rough', () => {
  const times = [0, 0, 2, 0, 0].map((level) => ({ level }));
  assert.deepEqual(slideLevels(times), [{ level: 0, from: 0, to: 37.5 }, { level: 2, from: 37.5, to: 62.5 }, { level: 0, from: 62.5, to: 100 }]);
});

test('puts a sign on the worst stretches of the slider only', () => {
  const parts = (...ends) => ends.map(([level, to], i) => ({ level, from: ends[i - 1]?.[1] ?? 0, to }));
  assert.deepEqual(slideSigns(parts([0, 100])), []);
  assert.deepEqual(slideSigns(parts([1, 40], [0, 60], [1, 100])), [{ level: 1, at: 20 }, { level: 1, at: 80 }]);
  assert.deepEqual(slideSigns(parts([1, 40], [2, 60], [1, 100])), [{ level: 2, at: 50 }]);
  // Two that are close share the sign of the longer one.
  assert.deepEqual(slideSigns(parts([0, 40], [2, 42], [0, 44], [2, 54], [0, 100])), [{ level: 2, at: 49 }]);
  // Even the narrowest slider has room for both: a sign is 14% of it with large text.
  assert.equal(slideSigns(parts([1, 20], [0, 22], [1, 27])).length, 2);
  assert.equal(slideSigns(parts([1, 20], [0, 22], [1, 25])).length, 1);
});

test('joins good times in a row into windows', () => {
  const windows = (...levels) => goodWindows(levels.map((level, i) => ({ departure: i * 1800, level }))).map(({ from, to }) => [from / 1800, to / 1800]);
  assert.deepEqual(windows(1, 0, 0, 0, 2, 0, 0), [[1, 3], [5, 6]]);
  // A single time is no window, and neither is a rough one.
  assert.deepEqual(windows(0, 1, 1, 0, 2), []);
  assert.deepEqual(windows(), []);
});

test('has a tick at each three hours of the clock', () => {
  const clock = (seconds) => offsetAt('America/Chicago', seconds, 0);
  const ticks = (now, departure) => {
    const times = slideRange({ now, departure, offsetAt: clock }).map((time) => ({ departure: time }));
    return slideTicks(times, clock).map((at) => {
      const { departure: time } = times[Math.round((at * (times.length - 1)) / 100)];
      return ((time + clock(time)) % 86400) / 3600;
    });
  };
  const day = [0, 3, 6, 9, 12, 15, 18, 21];
  // Leaving at 9:40, the first one is noon.
  assert.deepEqual(ticks(at('2027-01-11T15:40:00Z'), at('2027-01-11T15:40:00Z')), [12, 15, 18, 21, 0, 3, 6, 9]);
  // A later day, and the one with an hour more.
  assert.deepEqual(ticks(at('2027-01-11T15:40:00Z'), at('2027-01-14T18:00:00Z')), day);
  assert.deepEqual(ticks(at('2026-10-30T15:40:00Z'), at('2026-11-01T18:00:00Z')), day);
  // As far as the forecast reaches, which can be before the first.
  assert.deepEqual(slideTicks([at('2027-01-11T15:40:00Z'), at('2027-01-11T16:00:00Z')].map((departure) => ({ departure })), clock), []);
});
