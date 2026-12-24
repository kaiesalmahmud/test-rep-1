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
  const [start, end] = await getForecasts(samples, 0, fetchFn);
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

test('rates conditions by how much they matter to a driver', () => {
  const level = (code, gusts = 0) => riskLevel({ code, gusts });
  assert.deepEqual([0, 3, 45, 61, 65, 67, 75, 86, 95].map((code) => level(code)), [0, 0, 1, 1, 2, 2, 2, 2, 2]);
  assert.deepEqual([level(0, 60), level(0, 80)], [1, 2]);
});

test('has words for unknown codes', () => {
  assert.equal(describe(null).label, 'No forecast');
});
