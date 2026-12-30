import test from 'node:test';
import assert from 'node:assert/strict';
import { getForecasts, forecastsAt, compareTimes, describe, riskLevel, gravity } from '../site/js/weather.js';

const hour = 3600;
const place = (codes) => ({
  utc_offset_seconds: -21600,
  hourly: {
    time: codes.map((_, i) => i * hour),
    weather_code: codes,
    temperature_2m: codes.map((_, i) => i),
    precipitation_probability: codes.map(() => 10),
    wind_speed_10m: codes.map(() => 5),
    wind_gusts_10m: codes.map(() => 9),
    is_day: codes.map(() => 1),
  },
});

test('uses the hour the driver reaches each point', async () => {
  const samples = [{ lat: 1, lon: 1, time: 0 }, { lat: 2, lon: 2, time: 1.6 * hour }];
  let url;
  const fetchFn = async (asked) => {
    url = new URL(asked);
    return { ok: true, status: 200, json: async () => [place([0, 0, 0]), place([0, 3, 95])] };
  };
  const { forecasts: [start, end] } = await getForecasts(samples, 0, fetchFn);
  assert.equal(start.label, 'Clear');
  assert.equal(end.label, 'Thunderstorm');
  assert.equal(end.temperature, 2);
  assert.equal(end.arrival, 1.6 * hour);
  assert.equal(url.searchParams.get('latitude'), '1.0000,2.0000');
  // The whole forecast in local days, so no later departure or time zone is cut off.
  assert.equal(url.searchParams.get('timezone'), 'auto');
  assert.equal(url.searchParams.get('past_days'), '1');
  assert.equal(url.searchParams.get('forecast_days'), '16');
});

test('shows a moon for clear skies in the hours after dark', async () => {
  const answer = place([0, 0]);
  answer.hourly.is_day = [1, 0];
  let url;
  const fetchFn = async (asked) => {
    url = new URL(asked);
    return { ok: true, json: async () => [answer, answer] };
  };
  const { forecasts } = await getForecasts([{ lat: 1, lon: 1, time: 0 }, { lat: 2, lon: 2, time: hour }], 0, fetchFn);
  assert.match(url.searchParams.get('hourly'), /\bis_day\b/);
  assert.deepEqual(forecasts.map(({ icon, label }) => [icon, label]), [['☀️', 'Clear'], ['🌙', 'Clear']]);
});

test('changes only icons that show clear sky at night, and no labels', () => {
  const codes = [0, 1, 2, 3, 45, 61, 71, 95];
  const icons = (isDay) => codes.map((code) => describe(code, isDay).icon);
  assert.deepEqual(icons(true), ['☀️', '🌤️', '⛅', '☁️', '🌫️', '🌧️', '🌨️', '⛈️']);
  assert.deepEqual(icons(false), ['🌙', '🌙', '🌙', '☁️', '🌫️', '🌧️', '🌨️', '⛈️']);
  for (const code of codes) assert.equal(describe(code, false).label, describe(code, true).label);
});

test('explains a date without a forecast', async () => {
  const fetchFn = async () => ({ ok: true, status: 200, json: async () => place([0, 0, null]) });
  for (const departure of [2 * hour, 5 * hour]) {
    await assert.rejects(getForecasts([{ lat: 1, lon: 1, time: 0 }], departure, fetchFn), /earlier departure/);
  }
});

// One stop at the start and one an hour later, sharing the same weather.
const trip = [{ lat: 1, lon: 1, time: 0 }, { lat: 2, lon: 2, time: hour }];
const forecast = async (codes) => {
  let requests = 0;
  const fetchFn = async () => {
    requests++;
    return { ok: true, status: 200, json: async () => [place(codes), place(codes)] };
  };
  const result = await getForecasts(trip, 0, fetchFn);
  assert.equal(requests, 1);
  return result;
};

test('suggests the earliest departure with the least risk', async () => {
  const { better } = await forecast([95, 95, 61, 61, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  assert.equal(better.hours, 4);
  assert.equal(better.departure, 4 * hour);
  assert.deepEqual(better.forecasts.map((point) => point.label), ['Clear', 'Clear']);
});

test('prefers any amount of care to one hazard', async () => {
  const { better } = await forecast([95, 0, 95, 61, 61, 95, 95, 95, 95, 95, 95, 95, 95, 95]);
  assert.equal(better.hours, 3);
});

test('suggests nothing when waiting does not help', async () => {
  assert.equal((await forecast(Array(14).fill(61))).better, null);
  assert.equal((await forecast([0, 0, ...Array(12).fill(95)])).better, null);
});

test('looks no further than a day, or the end of the forecast', async () => {
  assert.equal((await forecast([...Array(25).fill(61), 0, 0])).better.hours, 24);
  assert.equal((await forecast([...Array(26).fill(61), 0, 0])).better, null);
  // The clear hour at the end cannot count, since the trip outlasts it.
  assert.equal((await forecast([61, 61, 61, 0])).better.hours, 2);
  assert.equal((await forecast([61, 61, 61, 0, null, null])).better.hours, 2);
  assert.equal((await forecast([61, 61, 61, 61])).hoursCompared, 2);
  assert.equal((await forecast(Array(30).fill(61))).hoursCompared, 24);
});

test('looks at earlier departures, but not before now', async () => {
  const places = [place([0, 0, 0, 61, 95, 95, 95]), place([0, 0, 0, 61, 95, 95, 95])];
  const look = (notBefore) => compareTimes(trip, places, 5 * hour, { isEarlier: true, notBefore });
  const { better, hoursCompared } = look(0);
  assert.deepEqual([better.hours, better.isEarlier, better.departure, hoursCompared], [4, true, hour, 5]);
  assert.deepEqual([look(2 * hour).better.hours, look(2 * hour).hoursCompared], [3, 3]);
  assert.deepEqual(look(5 * hour), { better: null, hoursCompared: 0 });
});

test('gives the forecast of another departure without asking again', async () => {
  const { places } = await getForecasts(trip, 0, async () => ({ ok: true, json: async () => [place([0, 0, 61, 95]), place([0, 0, 61, 95])] }));
  assert.deepEqual(forecastsAt(trip, places, 2 * hour).map(({ label }) => label), ['Light rain', 'Thunderstorm']);
  assert.equal(forecastsAt(trip, places, 3 * hour), null);
});

test('rates conditions by how much they matter to a driver', () => {
  const level = (code, gusts = 0) => riskLevel({ code, gusts });
  assert.deepEqual([0, 3, 45, 61, 65, 67, 75, 86, 95].map((code) => level(code)), [0, 0, 1, 1, 2, 2, 2, 2, 2]);
  assert.deepEqual([level(0, 60), level(0, 80)], [1, 2]);
});

test('counts visibility, new snow and wind from the side', () => {
  const level = (more) => riskLevel({ code: 0, gusts: 0, ...more });
  assert.deepEqual([5000, 1600, 400].map((visibility) => level({ visibility })), [0, 1, 2]);
  assert.deepEqual([0.9, 1, 5].map((newSnow) => level({ newSnow })), [0, 1, 2]);
  assert.deepEqual([49, 50].map((sideGusts) => level({ sideGusts })), [0, 1]);
});

test('reads the wind by the way the road runs, and snow from the hours before', async () => {
  const answer = place(Array(20).fill(0));
  Object.assign(answer.hourly, {
    temperature_2m: Array(20).fill(-2), wind_gusts_10m: Array(20).fill(55), wind_direction_10m: Array(20).fill(270),
    // The first hours are too long ago.
    visibility: Array(20).fill(300), snowfall: [9, 9, 9, 9, 9, 9, 0, 0, 0, 0, 0, 0, 0, 1, 1.5, 0, 0, 0, 9, 9],
  });
  const at = (heading, departure = 17 * hour) => forecastsAt([{ time: 0, heading }], [answer], departure)[0];
  assert.equal(Math.round(at(0).sideGusts), 55);
  assert.equal(Math.round(at(90).sideGusts), 0);
  assert.deepEqual([at(0).newSnow, at(0).visibility, at(0).level], [2.5, 300, 2]);
  answer.hourly.temperature_2m.fill(4);
  assert.equal(at(0).newSnow, 0);
  const { sideGusts, visibility, newSnow, level } = forecastsAt([{ time: 0, heading: 0 }], [place([0])], 0)[0];
  assert.deepEqual([sideGusts, visibility, newSnow, level], [0, Infinity, 0, 0]);
});

test('has words for unknown codes', () => {
  assert.equal(describe(null).label, 'No forecast');
});

test('takes missing numbers as not known', () => {
  const answer = place([0]);
  Object.assign(answer.hourly, { wind_gusts_10m: [55], wind_direction_10m: [null], snowfall: [3], temperature_2m: [null], visibility: [null] });
  const read = () => forecastsAt([{ time: 0, heading: 90 }], [answer], 0)[0];
  assert.deepEqual([read().sideGusts, read().newSnow, read().level], [0, 0, 0]);
  // Each counts by itself, and snow up to 1°C.
  answer.hourly.temperature_2m = [1];
  assert.deepEqual([read().newSnow, read().level], [3, 1]);
  Object.assign(answer.hourly, { temperature_2m: [5], wind_direction_10m: [0] });
  assert.deepEqual([read().sideGusts, read().newSnow, read().level], [55, 0, 1]);
});

test('uses the clock of the day of arrival', () => {
  const seconds = Date.parse('2027-03-14T08:00:00Z') / 1000;
  const answer = { ...place([0]), timezone: 'America/New_York', utc_offset_seconds: -18000 };
  answer.hourly.time = [seconds];
  assert.equal(forecastsAt([{ time: 0 }], [answer], seconds)[0].offset, -14400);
});

// A drive of four hours in Tennessee in January, where the sun is up from about 7 AM
// to 5 PM. The codes are by the hour, from midnight.
const january = Date.UTC(2027, 0, 11, 6) / 1000;
const drive = [0, 1, 2, 3, 4].map((hours) => ({ lat: 36, lon: -86, time: hours * hour }));
const compareFrom = (start, codeAt) => {
  const answer = place(Array.from({ length: 72 }, (_, i) => codeAt(i)));
  answer.hourly.time = answer.hourly.time.map((time) => january + time);
  return compareTimes(drive, drive.map(() => answer), january + start * hour);
};

test('prefers a drive by day to one through the night', () => {
  // Heavy rain until midnight. Leaving then is dry, but so is leaving in the morning.
  const { better } = compareFrom(12, (i) => (i < 24 ? 65 : 0));
  const leaves = (12 + better.hours) % 24;
  assert.ok(leaves >= 6 && leaves <= 8, `leaves at ${leaves}`);
  assert.ok(better.moreDark <= 1);
});

test('does not wait for the next day because of a little darkness', () => {
  assert.equal(compareFrom(14, (i) => (i < 16 ? 61 : 0)).better.hours, 2);
});

test('still leaves at night when only that avoids a hazard, and tells how dark it is', () => {
  const { better } = compareFrom(12, (i) => (i >= 24 && i < 29 ? 0 : 95));
  assert.equal(better.hours, 12);
  assert.equal(better.dark, 4);
  assert.equal(better.moreDark, 4);
});

test('does not count a stop as driving in the dark', () => {
  // Two hours of driving, a stop of eight, and two hours more.
  const withStop = [0, 1, 2, 11, 12].map((hours, i) => ({ lat: 36, lon: -86, time: hours * hour, drive: i * hour }));
  const answer = place(Array.from({ length: 72 }, (_, i) => (i < 9 ? 95 : 0)));
  answer.hourly.time = answer.hourly.time.map((time) => january + time);
  const { better } = compareTimes(withStop, withStop.map(() => answer), january + 8 * hour);
  // Leaves at 9, stops from 11 to 7 PM, and drives on until 9 PM.
  assert.equal(better.hours, 1);
  assert.equal(better.dark, 1.5);
});

test('finds ice graver than snow, and snow graver than heavy rain', () => {
  const [ice, snow, rain] = [66, 75, 65].map((code) => gravity({ code }));
  assert.ok(ice > snow && snow > rain);
  assert.ok(gravity({ code: 65, visibility: 300, newSnow: 6 }) > gravity({ code: 65 }));
  assert.equal(gravity({ code: 0, gusts: null }), 0);
});
