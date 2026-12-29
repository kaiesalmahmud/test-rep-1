// Stands in for every service on the internet, with one made-up trip: a straight
// drive of 200 miles east through Kansas, with rain halfway.
import { readFile } from 'node:fs/promises';

export const NOW = new Date('2027-01-11T15:00:00Z');
export const SHORT_LINK = 'https://maps.app.goo.gl/MadeUpTrip123';
export const WAFFLE_HOUSE = '1 Example Rd, Midway, KS';

const HOUR = 3600;
const START = { lat: 38.5, lon: -99 };
const END = { lat: 38.5, lon: -95.4 };
const MIDDLE = { lat: 38.5, lon: -97.2 };
export const FULL_LINK = `https://www.google.com/maps/dir/${START.lat},${START.lon}/${END.lat},${END.lon}/`;

const LEAFLET = new URL('../node_modules/leaflet/dist/', import.meta.url);
const PIXEL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');

// Answers for the services. What is not listed here gets no answer at all.
export async function standIn(context) {
  await context.route((url) => url.hostname !== 'localhost', (route) => route.abort());
  const answer = (address, use) => context.route((url) => url.href.startsWith(address), use);
  await answer('https://route-weather-links.', (route) => route.fulfill({ body: FULL_LINK, headers: { 'access-control-allow-origin': '*' } }));
  await answer('https://valhalla1.openstreetmap.de/route', (route) => route.fulfill({ json: drive() }));
  await answer('https://api.open-meteo.com/', (route) => route.fulfill({ json: forecast(new URL(route.request().url()).searchParams) }));
  await answer('https://api.weather.gov/', (route) => route.fulfill({ json: { features: [] } }));
  await answer('https://tile.openstreetmap.org/', (route) => route.fulfill({ contentType: 'image/png', body: PIXEL }));
  await answer('http://localhost:4173/data/waffle-houses.json', (route) => route.fulfill({ json: [[MIDDLE.lat, MIDDLE.lon, ...WAFFLE_HOUSE.split(', ')]] }));
  // The map library comes from npm, whose copy is packed differently, so the
  // page's fingerprint of the usual one is taken out.
  await answer('https://cdnjs.cloudflare.com/ajax/libs/leaflet/', async (route) => {
    const isStyle = route.request().url().endsWith('.css');
    await route.fulfill({
      contentType: isStyle ? 'text/css' : 'text/javascript',
      headers: { 'access-control-allow-origin': '*' },
      body: await readFile(new URL(isStyle ? 'leaflet.css' : 'leaflet.js', LEAFLET)),
    });
  });
  await context.route((url) => url.hostname === 'localhost' && url.pathname === '/', async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, body: (await response.text()).replaceAll(/ integrity="[^"]*"/g, '') });
  });
}

function drive() {
  const [length, time] = [322, 3 * HOUR];
  const line = [START, MIDDLE, END];
  return {
    trip: {
      legs: [{ shape: encodeLine(line), maneuvers: [{ begin_shape_index: 0, end_shape_index: line.length - 1, time, length, street_names: ['Example Highway'] }] }],
      summary: { length, time, has_toll: false, has_highway: true },
    },
  };
}

// The opposite of what the app does to read a line.
function encodeLine(points) {
  let text = '';
  let last = [0, 0];
  for (const { lat, lon } of points) {
    const next = [lat, lon].map((degrees) => Math.round(degrees * 1e6));
    next.forEach((value, i) => {
      const change = value - last[i];
      let rest = change < 0 ? ~(change << 1) : change << 1;
      for (; rest >= 32; rest >>= 5) text += String.fromCharCode((32 | (rest & 31)) + 63);
      text += String.fromCharCode(rest + 63);
    });
    last = next;
  }
  return text;
}

function forecast(query) {
  const first = Date.parse('2027-01-10T06:00:00Z') / 1000;
  const time = Array.from({ length: 17 * 24 }, (_, i) => first + i * HOUR);
  const all = (value) => time.map(() => value);
  return query.get('longitude').split(',').map((lon) => ({
    timezone: 'America/Chicago',
    utc_offset_seconds: -6 * HOUR,
    hourly: {
      time,
      temperature_2m: all(8),
      precipitation_probability: all(20),
      weather_code: all(Math.abs(lon - MIDDLE.lon) < 0.5 ? 63 : 1),
      wind_speed_10m: all(10),
      wind_gusts_10m: all(15),
      wind_direction_10m: all(270),
      visibility: all(20000),
      snowfall: all(0),
      is_day: all(1),
    },
  }));
}
