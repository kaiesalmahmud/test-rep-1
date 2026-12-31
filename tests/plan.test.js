import test from 'node:test';
import assert from 'node:assert/strict';
import { chosenOn, timeDrive, driveOf, alertsFor, leavingFor, leaveAt, countStops } from '../site/js/plan.js';

const HOUR = 3600;
const NOON = Date.parse('2027-01-11T18:00:00Z') / 1000; // 12 PM in Chicago.

// Two hours east, with a place to stop at halfway.
const planFor = ({ stay = 60, chosen = false, ...more } = {}) => ({
  stops: [{ name: 'A' }, { name: 'B' }],
  route: {
    points: [0, 1, 2].map((hour) => ({ lat: 40, lon: -95 + hour, time: hour * HOUR, distance: hour * 100000 })),
    duration: 2 * HOUR,
    via: [],
    waffles: [{ name: 'Waffle House', lat: 40, lon: -94, time: HOUR, distance: 100000, detour: 0, chosen, stay }],
  },
  kinds: { waffles: true, scenic: false },
  departure: NOON,
  arriveBy: null,
  isByArrival: false,
  isRouteLate: false,
  isUnderWay: false,
  ...more,
});

// Rain everywhere until an hour of the day, and a forecast that lasts for `hours`.
function answersFor({ dryFrom = -Infinity, hours = 48, alerts = [], isPending = false } = {}) {
  const time = Array.from({ length: hours + 6 }, (_, i) => NOON + (i - 6) * HOUR);
  const all = (value) => time.map(() => value);
  const place = { timezone: 'America/Chicago', utc_offset_seconds: -6 * HOUR, hourly: { time, temperature_2m: all(8), precipitation_probability: all(10), weather_code: time.map((at) => (at < dryFrom ? 63 : 1)), wind_speed_10m: all(5), wind_gusts_10m: all(5), wind_direction_10m: all(0), visibility: all(20000), snowfall: all(0), is_day: all(1) } };
  return { places: Array(5).fill(place), fetched: NOON, official: { alerts, missing: 0, outside: 0, isPending } };
}

// Nothing that is asked here may change what it is given.
function frozen(value) {
  if (value && typeof value === 'object') Object.values(Object.freeze(value)).forEach(frozen);
  return value;
}

const hoursOf = ({ forecasts }) => forecasts.map(({ arrival }) => (arrival - NOON) / HOUR);

test('drives by the plan, with the weather of each hour', () => {
  const [plan, answers] = [frozen(planFor()), frozen(answersFor({ dryFrom: NOON + HOUR }))];
  const drive = driveOf(plan, answers, NOON);
  assert.deepEqual(hoursOf(drive), [0, 0.5, 1, 1.5, 2]);
  assert.deepEqual(drive.forecasts.map(({ level }) => level > 0), [true, true, false, false, false]);
  assert.equal((drive.better.departure - NOON) / HOUR, 1);
  assert.equal(driveOf(plan, answersFor({ hours: 1 }), NOON), null);
});

test('counts a chosen stop only while its kind is switched on', () => {
  const plan = frozen(planFor({ chosen: true }));
  assert.equal(chosenOn(plan).length, 1);
  assert.deepEqual(hoursOf(driveOf(plan, answersFor(), NOON)), [0, 0.5, 1, 2.5, 3]);
  const without = { ...plan, kinds: { waffles: false, scenic: false } };
  assert.deepEqual(timeDrive(without).pauses, []);
  assert.deepEqual(hoursOf(driveOf(without, answersFor(), NOON)), [0, 0.5, 1, 1.5, 2]);
});

test('suggests no other time before the alerts are known, or once the drive has begun', () => {
  const rain = { dryFrom: NOON + HOUR };
  assert.equal(driveOf(planFor(), answersFor({ ...rain, isPending: true }), NOON).better, null);
  assert.equal(driveOf(planFor({ isUnderWay: true }), answersFor(rain), NOON).better, null);
  assert.ok(driveOf(planFor(), answersFor(rain), NOON).better);
});

test('meets an alert later after a stop before it', () => {
  const [from, to] = [1.5, 2].map((hour) => ({ lat: 40, lon: -95 + hour, time: hour * HOUR, distance: hour * 100000 }));
  // Over by 2 PM, and an hour more for drives that run late.
  const official = { alerts: [{ event: 'Flood Warning', level: 1, start: NOON, end: NOON + 0.75 * HOUR, stretches: [{ from, to }] }] };
  const alertsOn = (plan) => alertsFor({ official, pauses: timeDrive(plan).pauses }, driveOf(plan, answersFor(), NOON).forecasts).map(({ event }) => event);
  assert.deepEqual(alertsOn(planFor()), ['Flood Warning']);
  assert.deepEqual(alertsOn(planFor({ chosen: true })), []);
});

test('another time to leave is another plan, and keeps the one to arrive only if asked', () => {
  const plan = frozen(planFor({ arriveBy: '2027-01-11T16:00', isByArrival: true }));
  assert.deepEqual(leaveAt(plan, NOON + HOUR, { arriveBy: null }), { ...plan, departure: NOON + HOUR, arriveBy: null, isByArrival: false });
  const late = { ...plan, isByArrival: false, isRouteLate: true };
  assert.equal(leaveAt(late, NOON).isRouteLate, true);
  assert.equal(leaveAt(late, NOON, { isByArrival: true }).isRouteLate, false);
  const begun = leaveAt(late, NOON, { isByArrival: true, isUnderWay: true });
  assert.deepEqual([begun.arriveBy, begun.isByArrival, begun.isRouteLate], [null, false, false]);
});

test('leaves earlier for a stop to arrive on time, but not before now', () => {
  const answers = answersFor();
  const before = driveOf(planFor(), answers, NOON);
  const wanted = '2027-01-11T17:00'; // 5 PM, so at 3 PM without the stop and at 2 PM with it.
  assert.equal((leavingFor(wanted, before.forecasts, 2 * HOUR) - NOON) / HOUR, 3);
  const plan = frozen(planFor({ chosen: true, arriveBy: wanted, isByArrival: true, departure: NOON + 3 * HOUR }));
  const inTime = countStops(plan, before, NOON, false);
  assert.deepEqual([(inTime.plan.departure - NOON) / HOUR, inTime.plan.isByArrival, inTime.isLate], [2, true, false]);
  const tooLate = countStops(plan, before, NOON + 2.5 * HOUR, false);
  assert.deepEqual([(tooLate.plan.departure - NOON) / HOUR, tooLate.plan.isByArrival, tooLate.isLate], [3, false, true]);
  // Once under way, the drive only gets longer.
  const begun = countStops(plan, before, NOON + 4 * HOUR, true);
  assert.deepEqual([begun.plan.departure, begun.plan.arriveBy, begun.isLate], [plan.departure, null, false]);
});
