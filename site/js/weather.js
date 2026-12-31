// Gets the forecast for each point at the time the driver reaches it, and looks
// for a better time to leave.

import { sunAt, DARK } from './sun.js';
import { offsetAt } from './zones.js';

const HOUR = 3600;
const MOST_HOURS = { later: 24, earlier: 12 }; // A day later, so that there is a morning to compare.
const HOURS_PER_POINT = 6; // Of waiting, to be worth one point fewer that needs care.
const DARK_HOUR = 0.5; // How much an hour more in the dark counts, next to a point that needs care.
const SNOW_HOURS = 12; // How long new snow is likely to matter.
export const FORECAST_DAYS = 14;

// `fetched` is when the answer came. Showing it for another time does not make it newer.
export async function getForecasts(samples, departure, fetchFn = fetch) {
  const query = new URLSearchParams({
    latitude: samples.map((sample) => sample.lat.toFixed(4)).join(),
    longitude: samples.map((sample) => sample.lon.toFixed(4)).join(),
    hourly: 'temperature_2m,precipitation_probability,weather_code,wind_speed_10m,wind_gusts_10m,wind_direction_10m,visibility,snowfall,is_day',
    timeformat: 'unixtime',
    timezone: 'auto',
    // Everything there is, since days are counted in each place's own time.
    past_days: 1,
    forecast_days: 16,
  });
  const response = await fetchFn(`https://api.open-meteo.com/v1/forecast?${query}`, { signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error('The weather service is not answering. Try again in a minute.');
  const places = [await response.json()].flat();
  const forecasts = forecastsAt(samples, places, departure);
  if (!forecasts) throw new Error('There is no forecast that far ahead. Pick an earlier departure.');
  return { forecasts, places, fetched: Date.now() / 1000 };
}

// The forecast along the way for one departure, or null where it runs out.
export function forecastsAt(samples, places, departure) {
  const forecasts = samples.map((sample, i) => {
    const arrival = departure + sample.time;
    return { ...sample, arrival, ...pickHour(places[i], arrival, sample.heading) };
  });
  return forecasts.every((point) => point.known) ? forecasts : null;
}

// Finds a later departure with less risk, or an earlier one that is not before
// `notBefore`. Hazards count first, in the forecast or in the official alerts that
// `alertsFor(forecasts)` gives for a drive. Then more driving in the dark and a longer
// wait count against one. `better` is null if none beats the given one, and says how many
// hours of its drive are `dark`, and how many `moreDark` than now. `hoursCompared` is
// how far the forecast or the clock allowed.
export function compareTimes(samples, places, departure, { isEarlier = false, notBefore = -Infinity, alertsFor = () => [] } = {}) {
  const { judge, riskNow } = judgeFrom(samples, places, departure, alertsFor);
  let best = { cost: Infinity };
  let hoursCompared = 0;
  for (let hours = 1; hours <= MOST_HOURS[isEarlier ? 'earlier' : 'later']; hours++) {
    const other = departure + (isEarlier ? -hours : hours) * HOUR;
    const found = other < notBefore ? null : judge(other);
    if (!found) break;
    hoursCompared = hours;
    if (found.risk < riskNow && found.cost < best.cost) best = { hours, isEarlier, ...found };
  }
  return { better: best.hours ? best : null, hoursCompared };
}

// The best time to leave in each of some lists of them, by the same measure. Null for a
// list where none beats this departure.
export function bestIn(lists, samples, places, departure, alertsFor = () => []) {
  if (!lists.length) return [];
  const { judge, riskNow, waitCost } = judgeFrom(samples, places, departure, alertsFor);
  return lists.map((times) => {
    let best = null;
    for (const other of [...times].sort((a, b) => waitCost(a) - waitCost(b))) {
      // Every other one costs at least the wait for it.
      if (best && waitCost(other) >= best.cost) break;
      const found = judge(other);
      if (found?.risk < riskNow && found.cost < (best?.cost ?? Infinity)) best = found;
    }
    return best;
  });
}

// What another departure than this one costs. Null without a forecast.
function judgeFrom(samples, places, departure, alertsFor) {
  const now = forecastsAt(samples, places, departure);
  const darkNow = hoursInDark(now);
  const waitCost = (other) => Math.abs(other - departure) / HOUR / HOURS_PER_POINT;
  return {
    waitCost,
    riskNow: totalRisk(now, alertsFor(now)),
    judge(other) {
      const forecasts = forecastsAt(samples, places, other);
      if (!forecasts) return null;
      const dark = hoursInDark(forecasts);
      const moreDark = Math.max(0, dark - darkNow);
      const risk = totalRisk(forecasts, alertsFor(forecasts)) + moreDark * DARK_HOUR;
      return { departure: other, forecasts, dark, moreDark, risk, cost: risk + waitCost(other) };
    },
  };
}

// One hazardous point outweighs any number that only need care, so a drive with less
// risk is never a rougher one. An alert counts at each point that it covers. Gaps in the
// forecast count once for the whole drive, so never as much as a point that needs care:
// it is worth waiting three hours to leave at a time that is known to be fine instead.
function totalRisk(forecasts, alerts) {
  const storms = alerts.flatMap(({ level, stretches }) => stretches.map(({ from, to }) => ({ level, from: from.time, to: to.time })));
  const covers = ({ from, to }, { time }) => time >= from && time <= to;
  const levels = forecasts.map((point) => Math.max(point.level, ...storms.filter((storm) => covers(storm, point)).map(({ level }) => level)));
  // A storm between two points counts like one more point.
  levels.push(...storms.filter((storm) => !forecasts.some((point) => covers(storm, point))).map(({ level }) => level));
  return levels.reduce((total, level) => total + (level === 2 ? 1000 : Math.floor(level)), levels.includes(UNSURE) ? UNSURE : 0);
}

// Hours at the wheel between two points, without the time at a stop.
export function hoursDriven(from, to) {
  return ((to.drive ?? to.arrival) - (from.drive ?? from.arrival)) / HOUR;
}

function hoursInDark(forecasts) {
  const isDark = forecasts.map((point) => sunAt(point, point.arrival).height < DARK);
  return forecasts.slice(1).reduce((total, point, i) => total + ((isDark[i] + isDark[i + 1]) / 2) * hoursDriven(forecasts[i], point), 0);
}

function pickHour({ hourly, timezone: zone, utc_offset_seconds: usual }, arrival, heading) {
  let best = 0;
  hourly.time.forEach((time, i) => {
    if (Math.abs(time - arrival) < Math.abs(hourly.time[best] - arrival)) best = i;
  });
  const [direction, temperature] = [hourly.wind_direction_10m?.[best], hourly.temperature_2m[best]];
  // Null means not known, which must not count as north or as 0°C.
  const isKnown = (value) => Number.isFinite(value);
  const weather = {
    zone,
    offset: offsetAt(zone, arrival, usual),
    known: hourly.weather_code[best] !== null && Math.abs(hourly.time[best] - arrival) <= HOUR / 2,
    code: hourly.weather_code[best],
    temperature,
    rainChance: hourly.precipitation_probability[best],
    wind: hourly.wind_speed_10m[best],
    gusts: hourly.wind_gusts_10m[best],
    // The part of the gusts that hits the side of the car.
    sideGusts: isKnown(direction) && isKnown(heading) ? Math.abs(hourly.wind_gusts_10m[best] * Math.sin(((direction - heading) * Math.PI) / 180)) : 0,
    visibility: hourly.visibility?.[best] ?? Infinity, // Metres.
    // `riskLevel` takes these as calm and clear, which nobody measured.
    unknown: ['gusts', 'visibility'].filter((name) => !isKnown({ gusts: hourly.wind_gusts_10m, visibility: hourly.visibility }[name]?.[best])),
    newSnow: isKnown(temperature) && temperature <= 1 ? (hourly.snowfall ?? []).slice(Math.max(0, best - SNOW_HOURS + 1), best + 1).reduce((total, cm) => total + cm, 0) : 0,
  };
  return { ...weather, ...describe(weather.code, hourly.is_day[best] !== 0), level: riskLevel(weather) || (weather.unknown.length ? UNSURE : 0) };
}

const CONDITIONS = [
  [[0], '☀️', 'Clear'], [[1], '🌤️', 'Mostly clear'], [[2], '⛅', 'Partly cloudy'], [[3], '☁️', 'Cloudy'],
  [[45], '🌫️', 'Fog'], [[48], '🌫️', 'Freezing fog'], [[51, 53, 55], '🌦️', 'Drizzle'],
  [[56, 57], '🧊', 'Freezing drizzle'], [[61], '🌧️', 'Light rain'], [[63], '🌧️', 'Rain'], [[65], '🌧️', 'Heavy rain'],
  [[66, 67], '🧊', 'Freezing rain'], [[71], '🌨️', 'Light snow'], [[73], '🌨️', 'Snow'], [[75], '❄️', 'Heavy snow'],
  [[77], '🌨️', 'Snow grains'], [[80, 81], '🌧️', 'Showers'], [[82], '🌧️', 'Heavy showers'],
  [[85, 86], '🌨️', 'Snow showers'], [[95], '⛈️', 'Thunderstorm'], [[96, 99], '⛈️', 'Thunderstorm with hail'],
];

export function describe(code, isDay = true) {
  const [, icon, label] = CONDITIONS.find(([codes]) => codes.includes(code)) ?? [null, '❔', 'No forecast'];
  // Codes 0 to 2 let the sky show, so their icons have a sun by day.
  return { icon: !isDay && [0, 1, 2].includes(code) ? '🌙' : icon, label };
}

// From here on, each needs care.
export const SIDE = 50;
export const POOR_VIEW = 1609; // A mile.
export const SNOWY = 1;
export const WINDY = 60;

// The level between fine and care: nothing rough in the forecast, but the gusts or the
// visibility are missing, and could be.
export const UNSURE = 0.5;

// 0 is fine, 1 needs care, 2 is hazardous. Gusts are in km/h, visibility in metres
// and new snow in cm. The Weather Service calls fog dense under a quarter mile.
export function riskLevel({ code, gusts, sideGusts = 0, visibility = Infinity, newSnow = 0 }) {
  if ([48, 56, 57, 65, 66, 67, 82].includes(code) || (code >= 71 && code <= 77) || code >= 85 || gusts >= 80 || visibility < POOR_VIEW / 4 || newSnow >= 5) return 2;
  if (code >= 45 || gusts >= WINDY || sideGusts >= SIDE || visibility < POOR_VIEW || newSnow >= SNOWY) return 1;
  return 0;
}

// Tells apart points of the same level: the higher, the more it matters to a driver.
// Ice comes first, since it is hard to see and to drive on, and dangers add up.
export function gravity({ code, gusts, visibility = Infinity, newSnow = 0 }) {
  const of = (codes) => codes.includes(code);
  const weather = of([56, 57, 66, 67]) ? 4 : of([75, 86, 96, 99]) ? 3 : of([48, 71, 73, 77, 85, 95]) ? 2 : of([45, 65, 82]) ? 1 : 0;
  return weather + (gusts >= 80 ? 2 : 0) + (visibility < POOR_VIEW / 4 ? 2 : visibility < POOR_VIEW ? 1 : 0) + (newSnow >= 5 ? 2 : newSnow >= SNOWY ? 1 : 0);
}
