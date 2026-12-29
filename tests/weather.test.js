import test from 'node:test';
import assert from 'node:assert/strict';
import { getForecasts, forecastsAt, compareTimes, describe, riskLevel } from '../site/js/weather.js';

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

test('looks no further than 12 hours, or the end of the forecast', async () => {
  assert.equal((await forecast([...Array(13).fill(61), 0, 0])).better.hours, 12);
  assert.equal((await forecast([...Array(14).fill(61), 0, 0])).better, null);
  // The clear hour at the end cannot count, since the trip outlasts it.
  assert.equal((await forecast([61, 61, 61, 0])).better.hours, 2);
  assert.equal((await forecast([61, 61, 61, 0, null, null])).better.hours, 2);
  assert.equal((await forecast([61, 61, 61, 61])).hoursCompared, 2);
  assert.equal((await forecast(Array(20).fill(61))).hoursCompared, 12);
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

test('has words for unknown codes', () => {
  assert.equal(describe(null).label, 'No forecast');
});
