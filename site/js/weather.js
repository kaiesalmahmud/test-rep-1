// Gets the forecast for each point at the time the driver reaches it, and looks
// for a better time to leave.

import { offsetAt } from './zones.js';

const HOUR = 3600;
const MAX_WAIT_HOURS = 12;
const SNOW_HOURS = 12; // How long new snow is likely to matter.
export const FORECAST_DAYS = 14;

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
  const response = await fetchFn(`https://api.open-meteo.com/v1/forecast?${query}`);
  if (!response.ok) throw new Error('The weather service is not answering. Try again in a minute.');
  const places = [await response.json()].flat();
  const forecasts = forecastsAt(samples, places, departure);
  if (!forecasts) throw new Error('There is no forecast that far ahead. Pick an earlier departure.');
  return { forecasts, places, ...compareTimes(samples, places, departure) };
}

// The forecast along the way for one departure, or null where it runs out.
export function forecastsAt(samples, places, departure) {
  const forecasts = samples.map((sample, i) => {
    const arrival = departure + sample.time;
    return { ...sample, arrival, ...pickHour(places[i], arrival, sample.heading) };
  });
  return forecasts.every((point) => point.known) ? forecasts : null;
}

// Finds the closest later departure with the least risk, or an earlier one that
// is not before `notBefore`. `better` is null if none beats the given one, and
// `hoursCompared` is how far the forecast or the clock allowed.
export function compareTimes(samples, places, departure, { isEarlier = false, notBefore = -Infinity } = {}) {
  let best = { risk: totalRisk(forecastsAt(samples, places, departure)) };
  let hoursCompared = 0;
  for (let hours = 1; hours <= MAX_WAIT_HOURS; hours++) {
    const other = departure + (isEarlier ? -hours : hours) * HOUR;
    const forecasts = other < notBefore ? null : forecastsAt(samples, places, other);
    if (!forecasts) break;
    hoursCompared = hours;
    if (totalRisk(forecasts) < best.risk) best = { hours, isEarlier, departure: other, forecasts, risk: totalRisk(forecasts) };
  }
  return { better: best.hours ? best : null, hoursCompared };
}

// One hazardous point outweighs any number that only need care.
function totalRisk(forecasts) {
  return forecasts.reduce((total, { level }) => total + [0, 1, 1000][level], 0);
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
    newSnow: isKnown(temperature) && temperature <= 1 ? (hourly.snowfall ?? []).slice(Math.max(0, best - SNOW_HOURS + 1), best + 1).reduce((total, cm) => total + cm, 0) : 0,
  };
  return { ...weather, ...describe(weather.code, hourly.is_day[best] !== 0), level: riskLevel(weather) };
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

// 0 is fine, 1 needs care, 2 is hazardous. Gusts are in km/h, visibility in metres
// and new snow in cm. The Weather Service calls fog dense under a quarter mile.
export function riskLevel({ code, gusts, sideGusts = 0, visibility = Infinity, newSnow = 0 }) {
  if ([48, 56, 57, 65, 66, 67, 82].includes(code) || (code >= 71 && code <= 77) || code >= 85 || gusts >= 80 || visibility < POOR_VIEW / 4 || newSnow >= 5) return 2;
  if (code >= 45 || gusts >= 60 || sideGusts >= SIDE || visibility < POOR_VIEW || newSnow >= SNOWY) return 1;
  return 0;
}
