// Gets the forecast for each point at the time the driver reaches it, and looks
// for a better time to leave.

const HOUR = 3600;
const DAY = 24 * HOUR;
const MAX_WAIT_HOURS = 12;
// The forecast covers today and the 15 days after it.
const LAST_DAY = 15;
export const FORECAST_DAYS = 14;

export async function getForecasts(samples, departure, fetchFn = fetch) {
  const arrival = departure + samples.at(-1).time;
  // Dates are local to each place, so ask for a day extra on both sides, plus
  // the time covered by leaving later.
  const date = (seconds) => new Date(seconds * 1000).toISOString().slice(0, 10);
  const query = new URLSearchParams({
    latitude: samples.map((sample) => sample.lat.toFixed(4)).join(),
    longitude: samples.map((sample) => sample.lon.toFixed(4)).join(),
    hourly: 'temperature_2m,precipitation_probability,weather_code,wind_speed_10m,wind_gusts_10m',
    timeformat: 'unixtime',
    timezone: 'auto',
    start_date: date(departure - DAY),
    end_date: date(Math.min(arrival + MAX_WAIT_HOURS * HOUR + DAY, Math.max(arrival, Date.now() / 1000 + LAST_DAY * DAY))),
  });
  const response = await fetchFn(`https://api.open-meteo.com/v1/forecast?${query}`);
  if (response.status === 400) throw new Error(TOO_FAR);
  if (!response.ok) throw new Error('The weather service is not answering. Try again in a minute.');
  const places = [await response.json()].flat();
  const forecasts = forecastsAt(samples, places, departure);
  if (!forecasts) throw new Error(TOO_FAR);
  return { forecasts, better: betterDeparture(samples, places, departure, forecasts) };
}

// The forecast along the way for one departure, or null where it runs out.
function forecastsAt(samples, places, departure) {
  const forecasts = samples.map((sample, i) => {
    const arrival = departure + sample.time;
    return { ...sample, arrival, ...pickHour(places[i], arrival) };
  });
  return forecasts.every((point) => point.known) ? forecasts : null;
}

// The earliest later departure with the least risk, or null if none beats now.
function betterDeparture(samples, places, departure, forecasts) {
  let best = { forecasts, risk: totalRisk(forecasts) };
  for (let hours = 1; hours <= MAX_WAIT_HOURS; hours++) {
    const later = forecastsAt(samples, places, departure + hours * HOUR);
    if (later && totalRisk(later) < best.risk) {
      best = { hours, departure: departure + hours * HOUR, forecasts: later, risk: totalRisk(later) };
    }
  }
  return best.hours ? best : null;
}

// One hazardous point outweighs any number that only need care.
function totalRisk(forecasts) {
  return forecasts.reduce((total, { level }) => total + [0, 1, 1000][level], 0);
}

function pickHour({ hourly, utc_offset_seconds: offset }, arrival) {
  let best = 0;
  hourly.time.forEach((time, i) => {
    if (Math.abs(time - arrival) < Math.abs(hourly.time[best] - arrival)) best = i;
  });
  const weather = {
    offset,
    known: hourly.weather_code[best] !== null && Math.abs(hourly.time[best] - arrival) <= HOUR / 2,
    code: hourly.weather_code[best],
    temperature: hourly.temperature_2m[best],
    rainChance: hourly.precipitation_probability[best],
    wind: hourly.wind_speed_10m[best],
    gusts: hourly.wind_gusts_10m[best],
  };
  return { ...weather, ...describe(weather.code), level: riskLevel(weather) };
}

const TOO_FAR = 'There is no forecast that far ahead. Pick an earlier departure.';

const CONDITIONS = [
  [[0], '☀️', 'Clear'], [[1], '🌤️', 'Mostly clear'], [[2], '⛅', 'Partly cloudy'], [[3], '☁️', 'Cloudy'],
  [[45], '🌫️', 'Fog'], [[48], '🌫️', 'Freezing fog'], [[51, 53, 55], '🌦️', 'Drizzle'],
  [[56, 57], '🧊', 'Freezing drizzle'], [[61], '🌧️', 'Light rain'], [[63], '🌧️', 'Rain'], [[65], '🌧️', 'Heavy rain'],
  [[66, 67], '🧊', 'Freezing rain'], [[71], '🌨️', 'Light snow'], [[73], '🌨️', 'Snow'], [[75], '❄️', 'Heavy snow'],
  [[77], '🌨️', 'Snow grains'], [[80, 81], '🌧️', 'Showers'], [[82], '🌧️', 'Heavy showers'],
  [[85, 86], '🌨️', 'Snow showers'], [[95], '⛈️', 'Thunderstorm'], [[96, 99], '⛈️', 'Thunderstorm with hail'],
];

export function describe(code) {
  const [, icon, label] = CONDITIONS.find(([codes]) => codes.includes(code)) ?? [null, '❔', 'No forecast'];
  return { icon, label };
}

// 0 is fine, 1 needs care, 2 is hazardous. Gusts are in km/h.
export function riskLevel({ code, gusts }) {
  if ([48, 56, 57, 65, 66, 67, 82].includes(code) || (code >= 71 && code <= 77) || code >= 85 || gusts >= 80) return 2;
  if (code >= 45 || gusts >= 60) return 1;
  return 0;
}
