import test from 'node:test';
import assert from 'node:assert/strict';
import { getAlerts, alertsAt, alertLevel, describeAlerts, isTooEarly } from '../site/js/alerts.js';

const HOUR = 3600;
const iso = (seconds) => new Date(seconds * 1000).toISOString();
// A road due east, an hour for each degree, with a point every tenth.
const points = Array.from({ length: 41 }, (_, i) => ({ lat: 33, lon: -84 + i / 10, time: (i * HOUR) / 10, distance: i * 1000 }));
const samples = [0, 10, 20, 30, 40].map((i) => points[i]);

const alert = (event, from, to, more = {}) => ({
  geometry: null,
  ...more,
  properties: { id: `${event} ${from}`, event, severity: 'Severe', messageType: 'Alert', senderName: 'NWS Test', onset: iso(from), ends: to === null ? null : iso(to), expires: iso(from + HOUR), description: 'Text', parameters: {}, ...more.properties },
});
const box = (west, east) => ({ type: 'Polygon', coordinates: [[[west, 32], [east, 32], [east, 34], [west, 34], [west, 32]]] });

// `at` maps a longitude to the alerts for that point, or to a status.
const service = (at = {}, storms = []) => async (address) => {
  const point = new URL(address).searchParams.get('point');
  const answer = point ? at[Number(point.split(',')[1])] ?? [] : storms;
  if (answer === 'down') throw new TypeError('no connection');
  if (answer === 'outside') return { ok: false, status: 400, json: async () => ({ detail: 'Parameter "point" is invalid: out of bounds' }) };
  if (answer === 'broken') return { ok: false, status: 500, json: async () => ({}) };
  return { ok: true, status: 200, json: async () => ({ features: answer }) };
};
const find = async (...answers) => getAlerts(points, samples, service(...answers));

test('lists an alert once for the stretch it covers', async () => {
  const snow = alert('Winter Storm Warning', 0, 10 * HOUR);
  const { alerts, missing, outside } = await find({ '-83': [snow], '-82': [snow], '-80': [snow] });
  assert.deepEqual([missing, outside], [0, 0]);
  const [found, ...others] = alertsAt(alerts, 0, HOUR);
  assert.equal(others.length, 0);
  assert.equal(found.event, 'Winter Storm Warning');
  assert.deepEqual(found.stretches.map(({ from, to }) => [from.time / HOUR, to.time / HOUR]), [[1, 2], [4, 4]]);
  assert.equal(found.notices.length, 1);
  assert.equal(found.notices[0].sender, 'NWS Test');
});

test('joins the same kind of alert from different offices', async () => {
  const { alerts } = await find({ '-83': [alert('Wind Advisory', 0, 9 * HOUR)], '-82': [alert('Wind Advisory', 1, 9 * HOUR)] });
  const found = alertsAt(alerts, 0, HOUR);
  assert.equal(found.length, 1);
  assert.equal(found[0].stretches.length, 1);
  // Each office's times are shown in the local time of its own part.
  assert.deepEqual(found[0].notices.map(({ at }) => at.lon), [-83, -82]);
});

test('counts an alert only near the time the driver passes', async () => {
  const { alerts } = await find({ '-82': [alert('Flood Watch', 5 * HOUR, 6 * HOUR)] });
  const isFound = (departure) => alertsAt(alerts, departure * HOUR, HOUR).length === 1;
  // That point is two hours into the drive.
  assert.deepEqual([1.9, 2.1, 4.9, 5.1].map(isFound), [false, true, true, false]);
});

test('uses the time a notice runs out unless it holds until further notice', async () => {
  const statement = alert('Special Weather Statement', 0, null);
  const flood = alert('Flood Warning', 0, null, { properties: { parameters: { VTEC: ['/O.CON.KJAX.FL.W.0019.000000T0000Z-000000T0000Z/'] } } });
  const { alerts } = await find({ '-84': [statement, flood] });
  assert.equal(alertsAt(alerts, HOUR, HOUR).length, 2);
  assert.deepEqual(alertsAt(alerts, 50 * HOUR, HOUR).map(({ event }) => event), ['Flood Warning']);
});

test('finds a storm between two forecast points', async () => {
  const { alerts } = await find({}, [alert('Tornado Warning', 0, 4 * HOUR, { geometry: box(-82.75, -82.35) }), alert('Tornado Warning', 1, 4 * HOUR, { geometry: box(-90, -89) })]);
  const [found] = alertsAt(alerts, 0, HOUR);
  assert.equal(found.notices.length, 1);
  assert.equal(found.stretches.length, 1);
  // The road is inside from 12.5 to 16.5 km.
  const [{ from, to }] = found.stretches;
  assert.ok(Math.abs(from.distance - 12500) < 200 && Math.abs(to.distance - 16500) < 200);
});

test('names only the part of a storm area that is passed in time', async () => {
  const flood = (from, to) => alert('Flash Flood Warning', from * HOUR, to * HOUR, { geometry: box(-85, -79) });
  const passed = async (from, to) => {
    const { alerts } = await find({}, [flood(from, to)]);
    return alertsAt(alerts, 0, HOUR).flatMap(({ stretches }) => stretches.map((s) => [s.from.time / HOUR, s.to.time / HOUR, s.from.distance, s.to.distance].map((n) => Math.round(n * 100) / 100)));
  };
  assert.deepEqual(await passed(4.5, 6), [[3.5, 4, 35000, 40000]]);
  assert.deepEqual(await passed(0, 1), [[0, 2, 0, 20000]]);
  assert.deepEqual(await passed(5.5, 6), []);
});

test('uses the first place an alert covers, whichever answer comes first', async () => {
  const wind = alert('Wind Advisory', 0, 9 * HOUR);
  const slow = async (address) => {
    const { searchParams } = new URL(address);
    if (searchParams.get('point')?.endsWith(',-83.0000')) await new Promise((done) => setTimeout(done, 20));
    return service({ '-83': [wind], '-82': [wind] })(address);
  };
  const { alerts } = await getAlerts(points, samples, slow);
  assert.equal(alertsAt(alerts, 0, HOUR)[0].notices[0].at.lon, -83);
  const offices = async (address) => (new URL(address).searchParams.get('point')?.endsWith(',-83.0000')
    ? (await slow(address), service({ '-83': [wind] })(address))
    : service({ '-82': [alert('Wind Advisory', 1, 9 * HOUR)] })(address));
  const [{ notices }] = alertsAt((await getAlerts(points, samples, offices)).alerts, 0, HOUR);
  assert.deepEqual(notices.map(({ at }) => at.lon), [-83, -82]);
});

test('keeps separate storms apart', async () => {
  const storms = [box(-83.8, -83.7), box(-83.2, -83.1)].map((geometry, i) => alert('Tornado Warning', i, 4 * HOUR, { geometry }));
  const { alerts } = await find({}, storms);
  assert.equal(alertsAt(alerts, 0, HOUR)[0].stretches.length, 2);
});

test('finds a storm on a stretch that takes no time', async () => {
  const road = [points[0], { ...points[40], time: 0 }];
  const { alerts } = await getAlerts(road, road, service({}, [alert('Tornado Warning', 0, 4 * HOUR, { geometry: box(-82.05, -81.95) })]));
  assert.equal(alerts.length, 1);
});

test('finds a storm between two far points of a straight road', async () => {
  const road = [points[0], points[40]];
  const { alerts: [found] } = await getAlerts(road, road, service({}, [alert('Tornado Warning', 0, 4 * HOUR, { geometry: box(-82.05, -81.95) })]));
  const [{ from, to }] = found.stretches;
  assert.ok(from.time > 1.9 * HOUR && to.time < 2.1 * HOUR && from.time < to.time);
  assert.ok(from.distance > 19000 && to.distance < 21000);
});

test('tells apart what is outside the area and what could not be checked', async () => {
  const wind = alert('Wind Advisory', 0, 9 * HOUR);
  const { alerts, missing, outside } = await find({ '-84': 'outside', '-83': 'down', '-82': 'broken', '-81': [wind] });
  assert.deepEqual([missing, outside, alerts.length], [2, 1, 1]);
  assert.equal((await getAlerts(points, samples, service({}, 'down'))).missing, 1);
});

test('leaves out boats, beaches and cancelled alerts', async () => {
  const events = ['Rip Current Statement', 'High Surf Advisory', 'Small Craft Advisory', 'Storm Warning', 'Gale Watch'];
  const cancelled = alert('Wind Advisory', 0, 9 * HOUR, { properties: { messageType: 'Cancel' } });
  const { alerts } = await find({ '-84': [...events.map((event) => alert(event, 0, 9 * HOUR)), cancelled] });
  assert.deepEqual(alerts, []);
});

test('ranks warnings above the rest, and puts them first', async () => {
  assert.equal(alertLevel({ event: 'Tornado Warning', severity: 'Extreme' }), 2);
  assert.equal(alertLevel({ event: 'Winter Storm Watch', severity: 'Severe' }), 1);
  assert.equal(alertLevel({ event: 'Wind Advisory', severity: 'Moderate' }), 1);
  // These last for weeks along a swollen river.
  assert.equal(alertLevel({ event: 'Flood Warning', severity: 'Severe' }), 1);
  assert.equal(alertLevel({ event: 'Flash Flood Warning', severity: 'Severe' }), 2);
  const { alerts } = await find({ '-84': [alert('Wind Advisory', 0, 9 * HOUR)], '-81': [alert('Ice Storm Warning', 0, 9 * HOUR)] });
  assert.deepEqual(alertsAt(alerts, 0, HOUR).map(({ event }) => event), ['Ice Storm Warning', 'Wind Advisory']);
});

test('joins lines that were broken to a fixed width', async () => {
  const text = alert('Wind Advisory', 0, 9 * HOUR, { properties: { description: '* WHAT...Strong\nwinds.\n\n* WHERE...Here.', instruction: 'Slow\ndown.' } });
  const { alerts } = await find({ '-84': [text] });
  assert.equal(alerts[0].text, '* WHAT...Strong winds.\n\n* WHERE...Here.\n\nSlow down.');
});

test('joins forecast points across a stop, but not two storms on either side of it', () => {
  const place = (time, drive) => ({ lat: 1, lon: 1, distance: drive, time, drive });
  const alert = (isSample) => [{ event: 'Flood Watch', level: 1, start: 0, end: 1e6, stretches: [[0, 0], [9000, 1800]].map(([time, drive]) => ({ from: place(time, drive), to: place(time, drive), isSample })) }];
  assert.equal(alertsAt(alert(true), 0, 1800)[0].stretches.length, 1);
  const storms = alert(false);
  Object.assign(storms[0].stretches[1], { from: place(9000, 60), to: place(9000, 60) });
  assert.equal(alertsAt(storms, 0, 1800)[0].stretches.length, 2);
});

test('is too early for alerts from three days ahead', () => {
  const now = 1000;
  assert.equal(isTooEarly(now + 72 * 3600, now), false);
  assert.equal(isTooEarly(now + 72 * 3600 + 1, now), true);
  assert.equal(isTooEarly(now - 3600, now), false);
});

test('does not say that there are no alerts when it is too early for them', () => {
  const say = (alerts, more) => describeAlerts(alerts, { missing: 0, outside: 0, isEarly: true, ...more });
  const canChange = 'This far ahead, the forecast can still change.';
  assert.equal(say([], {}), `Too early for official alerts. ${canChange}`);
  assert.equal(say([{ event: 'Flood Warning' }], {}), `Too early for other alerts. ${canChange}`);
  assert.equal(say([], { isAbroad: true, outside: 3 }), `Official alerts cover the United States only. ${canChange}`);
  assert.equal(say([], { missing: 2 }), `Official alerts could not be checked. See weather.gov before you leave. ${canChange}`);
});

test('says what is not known about alerts', () => {
  const say = (alerts, more) => describeAlerts(alerts, { missing: 0, outside: 0, ...more });
  assert.match(say([], {}), /^No official alerts for now/);
  assert.match(say([], { isOffline: true }), /^Official alerts could not be checked/);
  // All were answered once, but an old answer is none, abroad or not.
  assert.match(say([], { asked: 5, isOffline: true }), /^Official alerts could not be checked/);
  assert.match(say([], { asked: 5, outside: 2, isOffline: true }), /^Official alerts could not be checked/);
  assert.match(say([{ event: 'Flood Watch' }], { missing: 1 }), /^Some alerts could not be checked/);
  // One answer of five is some of them, though it has no alerts. None is not.
  assert.match(say([], { asked: 5, missing: 4 }), /^Some alerts could not be checked/);
  assert.match(say([], { asked: 5, missing: 5 }), /^Official alerts could not be checked/);
  assert.match(say([], { asked: 5, missing: 3, outside: 2 }), /^Official alerts could not be checked/);
  assert.equal(say([], { asked: 5, missing: 1, isPending: true }), 'Checking official alerts…');
  assert.equal(say([{ event: 'Flood Watch' }], {}), 'Official alert by the National Weather Service.', 'its name stands elsewhere');
  assert.equal(say([{ event: 'Flood Watch' }, { event: 'Wind Advisory' }], {}), 'Official alerts by the National Weather Service.');
  assert.equal(say([], { isAbroad: true, outside: 3 }), 'Official alerts cover the United States only.');
});
