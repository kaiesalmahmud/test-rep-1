// Gets the forecast for each point at the time the driver reaches it.

const DAY = 86400;
export const FORECAST_DAYS = 14;

export async function getForecasts(samples, departure, fetchFn = fetch) {
  const arrivals = samples.map((sample) => departure + sample.time);
  // Dates are local to each place, so ask for a day extra on both sides.
  const date = (seconds) => new Date(seconds * 1000).toISOString().slice(0, 10);
  const query = new URLSearchParams({
    latitude: samples.map((sample) => sample.lat.toFixed(4)).join(),
    longitude: samples.map((sample) => sample.lon.toFixed(4)).join(),
    hourly: 'temperature_2m,precipitation_probability,weather_code,wind_speed_10m,wind_gusts_10m',
    timeformat: 'unixtime',
    timezone: 'auto',
    start_date: date(arrivals[0] - DAY),
    end_date: date(arrivals.at(-1) + DAY),
  });
  const response = await fetchFn(`https://api.open-meteo.com/v1/forecast?${query}`);
  if (response.status === 400) throw new Error('There is no forecast that far ahead. Pick an earlier departure.');
  if (!response.ok) throw new Error('The weather service is not answering. Try again in a minute.');
  const places = [await response.json()].flat();
  return samples.map((sample, i) => ({ ...sample, arrival: arrivals[i], ...pickHour(places[i], arrivals[i]) }));
}

function pickHour({ hourly, utc_offset_seconds: offset }, arrival) {
  let best = 0;
  hourly.time.forEach((time, i) => {
    if (Math.abs(time - arrival) < Math.abs(hourly.time[best] - arrival)) best = i;
  });
  const weather = {
    offset,
    code: hourly.weather_code[best],
    temperature: hourly.temperature_2m[best],
    rainChance: hourly.precipitation_probability[best],
    wind: hourly.wind_speed_10m[best],
    gusts: hourly.wind_gusts_10m[best],
  };
  return { ...weather, ...describe(weather.code), level: riskLevel(weather) };
}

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
