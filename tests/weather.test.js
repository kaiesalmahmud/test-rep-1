import test from 'node:test';
import assert from 'node:assert/strict';
import { getForecasts, forecastsAt, compareTimes, bestIn, describe, riskLevel, gravity } from '../site/js/weather.js';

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
    visibility: codes.map(() => 20000),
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
  const { forecasts: [start, end], fetched } = await getForecasts(samples, 0, fetchFn);
  assert.equal(start.label, 'Clear');
  assert.equal(end.label, 'Thunderstorm');
  assert.equal(end.temperature, 2);
  assert.equal(end.arrival, 1.6 * hour);
  assert.ok(Math.abs(fetched - Date.now() / 1000) < 60);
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

test('says which of the wind and the visibility are missing', async () => {
  const look = async (change) => {
    const answer = place([0, 0]);
    Object.assign(answer.hourly, { visibility: [20000, 20000] }, change);
    const { forecasts: [point] } = await getForecasts([{ lat: 1, lon: 1, time: 0 }], 0, async () => ({ ok: true, json: async () => answer }));
    return [point.level, point.unknown];
  };
  assert.deepEqual(await look({}), [0, []]);
  assert.deepEqual(await look({ visibility: [0, 0], wind_gusts_10m: [0, 0] }), [2, []], 'zero is a number');
  assert.deepEqual(await look({ visibility: [null, null] }), [0.5, ['visibility']]);
  assert.deepEqual(await look({ visibility: [null, null], wind_gusts_10m: [null, null] }), [0.5, ['gusts', 'visibility']]);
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
  const { places } = await getForecasts(trip, 0, fetchFn);
  const result = compareTimes(trip, places, 0);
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

// Leaves at 0 and arrives an hour later. The alert is at the arrival, between two hours.
const compareWith = (codes, { level = 2, from, to, at = hour }, options) => compareTimes(trip, [place(codes), place(codes)], 0, {
  ...options,
  alertsFor: ([{ arrival: departure }]) => (departure + at >= from * hour && departure + at <= to * hour ? [{ event: 'Made up', level, stretches: [{ from: { time: at }, to: { time: at } }] }] : []),
});
const rainThenClear = [61, 61, ...Array(28).fill(0)];

test('never suggests a dry drive into a graver official alert', () => {
  assert.equal(compareWith(rainThenClear, { from: 90, to: 99 }).better.hours, 2, 'without the alert');
  assert.equal(compareWith(rainThenClear, { from: 2, to: 5 }).better.hours, 5, 'waits until the alert is over');
  assert.equal(compareWith(rainThenClear, { from: 2, to: 99 }).better, null, 'no drive is better');
  // A storm between two points counts too.
  assert.equal(compareWith(rainThenClear, { from: 1, to: 99, at: hour / 2 }).better, null);
});

test('counts a storm between two points also when a point is as rough', () => {
  const codes = [75, 75, 75, 0, 0, 0];
  const storm = (from) => [{ event: 'Made up', level: 2, stretches: [{ from: { time: from }, to: { time: from } }] }];
  const three = [...trip, { lat: 3, lon: 3, time: 2 * hour }];
  const look = (alertsFor) => compareTimes(three, three.map((_, i) => place(i ? Array(30).fill(0) : codes)), 0, { alertsFor }).better;
  // It snows at the start either way until the fourth hour, so only the storm differs.
  assert.equal(look(() => []).hours, 3);
  assert.equal(look(([{ arrival }]) => (arrival === 3 * hour ? storm(1.5 * hour) : [])).hours, 4);
  const snow = Array(30).fill(75);
  const { better } = compareTimes(three, three.map((_, i) => place(i ? Array(30).fill(0) : snow)), 0, { alertsFor: ([{ arrival }]) => (arrival < 2 * hour ? storm(1.5 * hour) : []) });
  assert.equal(better.hours, 2);
  // One warning can meet the road twice. Its part at the first point must not hide the other.
  const twice = ([{ arrival }]) => [{ event: 'Made up', level: 2, stretches: [0, ...(arrival < 2 * hour ? [1.5 * hour] : [])].map((time) => ({ from: { time }, to: { time } })) }];
  assert.equal(compareTimes(three, three.map((_, i) => place(i ? Array(30).fill(0) : snow)), 0, { alertsFor: twice }).better.hours, 2);
});

test('suggests a drive that misses the official alert on this one', () => {
  const clear = Array(30).fill(0);
  assert.equal(compareWith(clear, { from: 0, to: 3 }).better.hours, 3);
  assert.equal(compareWith(clear, { level: 1, from: 0, to: 3 }).better.hours, 3);
  // Some rain is better than a warning.
  assert.equal(compareWith(Array(30).fill(61), { from: 0, to: 3 }).better.hours, 3);
});

test('keeps to the level of this drive or below for every mix of weather and alerts', () => {
  const worst = (forecasts, alerts) => Math.max(...forecasts.map(({ level }) => level), ...alerts.map(({ level }) => level));
  let suggested = 0;
  for (let mix = 0; mix < 300; mix++) {
    const pick = (i, of) => of[(mix * 7 + i * i * 3 + ((mix * i) % 5)) % of.length];
    const codes = Array.from({ length: 30 }, (_, i) => pick(i, [0, 61, 0, 75, 3]));
    const alertsFor = ([{ arrival }]) => {
      const level = pick(arrival / hour + 1, [0, 2, 1, 0]);
      return level ? [{ event: 'Made up', level, stretches: [{ from: { time: 0 }, to: { time: hour } }] }] : [];
    };
    const places = [place(codes), place(codes)];
    const now = forecastsAt(trip, places, 0);
    const { better } = compareTimes(trip, places, 0, { alertsFor });
    if (!better) continue;
    suggested++;
    assert.ok(worst(better.forecasts, alertsFor(better.forecasts)) <= worst(now, alertsFor(now)), `mix ${mix}`);
  }
  assert.ok(suggested > 50, `${suggested} suggestions`);
});

test('looks at alerts for an earlier departure too', () => {
  const codes = [0, 0, 0, 0, 0, 61, 61];
  const look = (alertsFor) => compareTimes(trip, [place(codes), place(codes)], 5 * hour, { isEarlier: true, notBefore: 0, alertsFor }).better.departure;
  assert.equal(look(() => []), 3 * hour);
  const alert = [{ event: 'Made up', level: 2, stretches: [{ from: { time: 0 }, to: { time: hour } }] }];
  assert.equal(look(([{ arrival }]) => (arrival >= 2 * hour && arrival < 5 * hour ? alert : [])), hour);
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
  const bare = place([0]);
  delete bare.hourly.visibility;
  const { sideGusts, visibility, newSnow, level } = forecastsAt([{ time: 0, heading: 0 }], [bare], 0)[0];
  assert.deepEqual([sideGusts, visibility, newSnow, level], [0, Infinity, 0, 0.5]);
});

test('has words for unknown codes', () => {
  assert.equal(describe(null).label, 'No forecast');
});

test('takes missing numbers as not known', () => {
  const answer = place([0]);
  Object.assign(answer.hourly, { wind_gusts_10m: [55], wind_direction_10m: [null], snowfall: [3], temperature_2m: [null], visibility: [null] });
  const read = () => forecastsAt([{ time: 0, heading: 90 }], [answer], 0)[0];
  assert.deepEqual([read().sideGusts, read().newSnow, read().level], [0, 0, 0.5]);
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

test('finds the best of several times to leave, which can be in the middle of them', () => {
  const trip = [{ lat: 0, lon: 0, time: 0 }, { lat: 0, lon: 0, time: hour }];
  // Rain at 2 PM where noon is 12 hours after midnight. It gets dark after 6 PM and light at 6 AM.
  const codes = Array.from({ length: 60 }, (_, i) => (i <= 16 ? 95 : 0));
  const places = [place(codes), place(codes)];
  const night = Array.from({ length: 24 }, (_, i) => (20 + i / 2) * hour);
  // At dawn, half an hour more is worth it for less of the drive in the dark.
  const dawn = [29, 29.5, 30, 30.5, 31].map((hours) => hours * hour);
  const long = [0, 1, 2].map((hours) => ({ lat: 0, lon: 0, time: hours * hour }));
  const [bright] = bestIn([dawn], long, [...places, places[0]], 14 * hour);
  assert.ok(bright.departure > dawn[0] && bright.departure < dawn.at(-1), `${bright.departure / hour}`);
  const [found, none] = bestIn([night, [15 * hour]], trip, places, 14 * hour);
  assert.equal(none, null);
  // All of the driving in the dark costs less than waiting for the whole night.
  const costs = night.map((time) => bestIn([[time]], trip, places, 14 * hour)[0].cost);
  assert.equal(found.cost, Math.min(...costs));
  assert.deepEqual(bestIn([], trip, places, 14 * hour), []);
});

test('takes a drive with gaps for neither fine nor rough', () => {
  const [calm, gaps, rain] = [place([0, 0, 0]), place([0, 0, 0]), place([61, 61, 61])];
  gaps.hourly.wind_gusts_10m = [null, null, null];
  const levelOf = (one) => forecastsAt([{ time: 0 }], [one], 0)[0].level;
  assert.ok(levelOf(calm) < levelOf(gaps) && levelOf(gaps) < levelOf(rain));
  // Rain alone needs care, whatever the wind.
  rain.hourly.wind_gusts_10m = [null, null, null];
  assert.equal(levelOf(rain), 1);
});

test('offers a drive that is known to be fine before a closer one with gaps', () => {
  const one = place([61, 0, 0, 0]);
  one.hourly.wind_gusts_10m = [9, null, 9, 9];
  assert.equal(compareTimes([{ time: 0 }], [one], 0).better.hours, 2);
  one.hourly.wind_gusts_10m = [9, null, null, null];
  assert.equal(compareTimes([{ time: 0 }], [one], 0).better.hours, 1);
  // For more than three hours, waiting is not worth it.
  const isFineAfter = (hours) => {
    const other = place(Array(8).fill(0));
    other.hourly.weather_code[0] = 61;
    other.hourly.wind_gusts_10m = other.hourly.time.map((_, i) => (i > hours ? 9 : null));
    return compareTimes([{ time: 0 }], [other], 0).better.hours;
  };
  assert.deepEqual([1, 2, 5].map(isFineAfter), [2, 3, 1]);
});

test('counts gaps on a whole drive for less than one place with rain', () => {
  const drive = Array.from({ length: 4 }, () => ({ time: 0 }));
  // One place with rain now, and gaps everywhere an hour later.
  const places = [61, 0, 0, 0].map((code) => place([code, 0]));
  for (const { hourly } of places) hourly.wind_gusts_10m = [9, null];
  assert.equal(compareTimes(drive, places, 0).better?.hours, 1);
  // Rain at one place with gaps now, and at two places an hour later.
  const more = [[61, 61], [0, 61], [0, 0], [0, 0]].map((codes) => place(codes));
  for (const { hourly } of more) hourly.wind_gusts_10m = [null, 9];
  assert.equal(compareTimes(drive, more, 0).better, null);
});
