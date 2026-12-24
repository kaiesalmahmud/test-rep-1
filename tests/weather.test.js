import test from 'node:test';
import assert from 'node:assert/strict';
import { getForecasts, describe, riskLevel } from '../site/js/weather.js';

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
});

test('explains a date without a forecast', async () => {
  const fetchFn = async () => ({ ok: false, status: 400 });
  await assert.rejects(getForecasts([{ lat: 1, lon: 1, time: 0 }], 0, fetchFn), /earlier departure/);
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
});

test('does not ask for dates past the end of the forecast', async () => {
  const now = Date.now() / 1000;
  let url;
  const fetchFn = async (asked) => {
    url = new URL(asked);
    return { ok: false, status: 400 };
  };
  await assert.rejects(getForecasts(trip, now + 14.9 * 24 * hour, fetchFn));
  const last = new Date((now + 15 * 24 * hour) * 1000).toISOString().slice(0, 10);
  assert.equal(url.searchParams.get('end_date'), last);
});

test('rates conditions by how much they matter to a driver', () => {
  const level = (code, gusts = 0) => riskLevel({ code, gusts });
  assert.deepEqual([0, 3, 45, 61, 65, 67, 75, 86, 95].map((code) => level(code)), [0, 0, 1, 1, 2, 2, 2, 2, 2]);
  assert.deepEqual([level(0, 60), level(0, 80)], [1, 2]);
});

test('has words for unknown codes', () => {
  assert.equal(describe(null).label, 'No forecast');
});
