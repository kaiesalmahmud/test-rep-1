import test from 'node:test';
import assert from 'node:assert/strict';
import { chosenOn, timeDrive, driveOf, alertsFor, leavingFor, leaveAt, leaveOn, countStops, goodTimes, steadyAlerts, stopImpact } from '../site/js/plan.js';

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

// The rough hours, counted from noon.
function roughIn(...hours) {
  const answers = answersFor();
  const { hourly } = answers.places[0];
  hourly.weather_code = hourly.time.map((time) => (hours.some(([from, to]) => time >= NOON + from * HOUR && time < NOON + to * HOUR) ? 63 : 1));
  return answers;
}

test('gives at most two windows of good times, the best one first', () => {
  const offers = (answers, more = {}) => {
    const plan = frozen(planFor(more));
    const times = Array.from({ length: 49 }, (_, i) => NOON + (i * HOUR) / 2)
      .map((departure) => ({ departure, level: Math.max(...driveOf({ ...plan, departure }, answers, NOON).forecasts.map(({ level }) => level)) }));
    return goodTimes(plan, answers, driveOf(plan, answers, NOON), times)
      .map(({ departure, window }) => [departure, window?.from, window?.to].map((time) => time && (time - NOON) / HOUR));
  };
  // Rain at noon, in the evening and in the night.
  const answers = roughIn([-6, 1], [6, 9], [14, 17]);
  assert.deepEqual(offers(answers), [[1, 1, 3.5], [9, 9, 11.5]]);
  assert.deepEqual(offers(roughIn([-6, 48])), []);
  // Nothing to offer for a drive that is fine.
  assert.deepEqual(offers(answers, { departure: NOON + 2 * HOUR }), []);
  assert.deepEqual(offers(answers, { isUnderWay: true }), []);
  assert.deepEqual(offers({ ...answers, official: { ...answers.official, isPending: true } }), []);
  // For a trip by its arrival, only what is not later. Else an earlier time counts too.
  assert.deepEqual(offers(answers, { departure: NOON + 7 * HOUR, isByArrival: true }), [[3.5, 1, 3.5]]);
  assert.deepEqual(offers(roughIn([5, 48]), { departure: NOON + 6 * HOUR }), [[2.5, 0, 2.5]]);
});

test('offers no stretch of good times twice, and the best time of each', () => {
  const answers = roughIn([-6, 2], [4, 6], [9, 10]);
  for (let minutes = 0; minutes < 60; minutes += 5) {
    const plan = frozen(planFor({ departure: NOON + minutes * 60 }));
    const at = (departure) => driveOf({ ...plan, departure }, answers, NOON);
    const times = Array.from({ length: 49 }, (_, i) => NOON + (i * HOUR) / 2).map((departure) => ({ departure, level: Math.max(...at(departure).forecasts.map(({ level }) => level)) }));
    const offers = goodTimes(plan, answers, at(plan.departure), times);
    assert.equal(offers.length, 2, `${minutes}`);
    const [first, second] = offers;
    assert.ok(first.cost <= second.cost);
    const [a, b] = offers.map(({ departure, window }) => window ?? { from: departure, to: departure }).sort((one, other) => one.from - other.from);
    assert.ok(b.from - a.to > HOUR / 2, `${minutes}`);
    for (const { forecasts } of offers) assert.ok(forecasts.every(({ level }) => level === 0));
  }
});

test('gives a time with gaps in the forecast only where no good one is known', () => {
  const plan = frozen(planFor());
  const offers = (dryFrom, unknownTo) => {
    const answers = answersFor({ dryFrom });
    const { hourly } = answers.places[0];
    hourly.wind_gusts_10m = hourly.time.map((time) => (time < unknownTo ? null : 5));
    const drive = driveOf(plan, answers, NOON);
    const times = Array.from({ length: 49 }, (_, i) => NOON + (i * HOUR) / 2).map((departure) => ({ departure, level: Math.max(...driveOf({ ...plan, departure }, answers, NOON).forecasts.map(({ level }) => level)) }));
    return goodTimes(plan, answers, drive, times).map(({ departure, window }) => [(departure - NOON) / HOUR, Boolean(window)]);
  };
  assert.deepEqual(offers(NOON + 2 * HOUR, NOON + 5 * HOUR), [[5, true]]);
  assert.deepEqual(offers(NOON + 2 * HOUR, Infinity), [[2, false]]);
  // Nothing better to offer where only the wind is not known.
  assert.deepEqual(offers(-Infinity, NOON + 5 * HOUR), []);
});

test('offers no good times that cost more in the dark than they are worth', () => {
  // One rainy point on arrival, against two hours in the dark.
  const answers = roughIn([2, 7], [12, 48]);
  const plan = frozen(planFor());
  const drive = driveOf(plan, answers, NOON);
  assert.equal(drive.better, null);
  const times = [0, 7, 7.5, 8].map((hours) => ({ departure: NOON + hours * HOUR, level: hours ? 0 : 1 }));
  assert.deepEqual(goodTimes(plan, answers, drive, times), []);
});

test('suggests no other time before the alerts are known, or once the drive has begun', () => {
  const rain = { dryFrom: NOON + HOUR };
  assert.equal(driveOf(planFor(), answersFor({ ...rain, isPending: true }), NOON).better, null);
  assert.equal(driveOf(planFor({ isUnderWay: true }), answersFor(rain), NOON).better, null);
  assert.ok(driveOf(planFor(), answersFor(rain), NOON).better);
});

test('looks for an earlier time when there is one to arrive, but not before now', () => {
  const plan = frozen(planFor({ departure: NOON + 3 * HOUR, arriveBy: '2027-01-11T17:00', isByArrival: true }));
  // Rain from 3 PM on.
  const { places: [place], ...rest } = answersFor();
  const wet = { ...place, hourly: { ...place.hourly, weather_code: place.hourly.time.map((at) => (at < NOON + 3 * HOUR ? 1 : 63)) } };
  const answers = { ...rest, places: Array(5).fill(wet) };
  const found = driveOf(plan, answers, NOON);
  assert.deepEqual([(found.better.departure - NOON) / HOUR, found.hoursCompared], [0, 3]);
  assert.deepEqual([driveOf(plan, answers, NOON + 2 * HOUR).hoursCompared], [1]);
});

test('takes chosen stops of both kinds in the order of the road', () => {
  const plan = planFor({ chosen: true, kinds: { waffles: true, scenic: true } });
  plan.route.scenic = [{ name: 'Overlook', distance: 50000, chosen: true }, { name: 'Falls', distance: 150000, chosen: false }];
  assert.deepEqual(chosenOn(plan).map(({ name }) => name), ['Overlook', 'Waffle House']);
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
  // Who left on time a moment ago is not late.
  const justLeft = countStops({ ...plan, departure: NOON + 2 * HOUR }, before, NOON + 2 * HOUR + 60, false);
  assert.deepEqual([(justLeft.plan.departure - NOON) / HOUR, justLeft.plan.isByArrival, justLeft.isLate], [2, true, false]);
  // Once under way, the drive only gets longer.
  const begun = countStops(plan, before, NOON + 4 * HOUR, true);
  assert.deepEqual([begun.plan.departure, begun.plan.arriveBy, begun.isLate], [plan.departure, null, false]);
});

test('tells what a stop changes', () => {
  const alert = { event: 'Winter Storm Warning', level: 2, start: NOON + 3.25 * HOUR, end: NOON + 6 * HOUR, stretches: [{ from: { time: 1.5 * HOUR, distance: 150000 }, to: { time: 2 * HOUR, distance: 200000 } }] };
  const tripFor = (plan, answers) => ({ plan, drive: driveOf(plan, answers, NOON) });
  const calm = answersFor();
  const before = frozen(tripFor(planFor(), calm));
  assert.deepEqual(stopImpact(before, before, calm.official), { longer: 0, isMoved: false, late: 0, alert: null, worst: null });
  // An hour there meets an alert that starts more than an hour after the arrival before.
  const official = { alerts: [alert], missing: 0, outside: 0, isPending: false };
  const after = frozen(tripFor(planFor({ chosen: true }), calm));
  const met = stopImpact(before, after, official);
  assert.equal(met.longer, HOUR);
  assert.equal(met.alert.event, 'Winter Storm Warning');
  // Taking the stop out again has nothing new.
  assert.deepEqual(stopImpact(after, before, official), { longer: -HOUR, isMoved: false, late: 0, alert: null, worst: null });
  // Arriving by 2 PM is an hour out of reach.
  assert.equal(stopImpact(before, tripFor(planFor({ chosen: true, arriveBy: '2027-01-11T14:00' }), calm), calm.official).late, HOUR);
  // To arrive by 4 PM, it can leave an hour earlier instead.
  const wanted = { arriveBy: '2027-01-11T16:00', isByArrival: true };
  const moved = stopImpact(tripFor(planFor({ ...wanted, departure: NOON + 2 * HOUR }), calm), tripFor(planFor({ ...wanted, chosen: true, departure: NOON + HOUR }), calm), calm.official);
  assert.deepEqual([moved.longer, moved.isMoved, moved.late], [HOUR, true, 0]);
  // The same alert is news again where it is graver.
  const milder = { ...official, alerts: [{ ...alert, level: 1, start: NOON }, alert] };
  assert.equal(stopImpact(before, after, milder).alert.level, 2);
  // Rain that starts at 3 PM.
  const wet = answersFor();
  for (const place of wet.places) place.hourly = { ...place.hourly, weather_code: place.hourly.time.map((time) => (time >= NOON + 3 * HOUR ? 63 : 1)) };
  const { worst } = stopImpact(tripFor(planFor(), wet), tripFor(planFor({ chosen: true }), wet), wet.official);
  assert.equal(worst.arrival, NOON + 3 * HOUR);
});

test('says when to leave on another route, with its stops', () => {
  const plan = planFor();
  const { forecasts } = driveOf(plan, answersFor());
  const at = (wanted, now, route = plan) => leaveOn(route, wanted, forecasts, NOON, now);
  assert.deepEqual([at(null, NOON).departure, at(null, NOON).isByArrival], [NOON, false]);
  const wanted = '2027-01-11T15:00';
  assert.deepEqual([at(wanted, NOON).departure, at(wanted, NOON).isByArrival], [NOON + HOUR, true]);
  // An hour at a stop has to be left for, too.
  assert.equal(at(wanted, NOON, planFor({ chosen: true })).departure, NOON);
  // Too late to be there in time, it leaves now.
  const late = at(wanted, NOON + 2 * HOUR);
  assert.deepEqual([late.departure, late.isByArrival], [NOON + 2 * HOUR, false]);
});

test('finds the alerts that every time to leave meets', () => {
  const [flood, wind, storm] = [{ event: 'Flood Warning', level: 1 }, { event: 'Wind Advisory', level: 1 }, { event: 'Ice Storm Warning', level: 2 }];
  assert.deepEqual(steadyAlerts([[flood, wind], [wind, flood], [flood]]), ['Flood Warning']);
  assert.deepEqual(steadyAlerts([[flood], []]), [], 'one that ends tells the times apart');
  assert.deepEqual(steadyAlerts([[storm, flood], [storm, flood]]), ['Flood Warning'], 'a hazard marks the times itself');
  assert.deepEqual(steadyAlerts([[flood], [{ ...flood, level: 2 }]]), [], 'it can become one');
  assert.deepEqual(steadyAlerts([]), []);
});
