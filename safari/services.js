// Stands in for every service on the internet, with one made-up trip: a straight
// drive of 200 miles east through Kansas, with rain from halfway almost to the end.

export const NOW = new Date('2027-01-11T15:00:00Z');
export const SHORT_LINK = 'https://maps.app.goo.gl/MadeUpTrip123';
export const WAFFLE_HOUSE = '1 Example Rd, Midway, KS';

const HOUR = 3600;
const START = { lat: 38.5, lon: -99 };
const END = { lat: 38.5, lon: -95.4 };
const MIDDLE = { lat: 38.5, lon: -97.2 };
export const FULL_LINK = `https://www.google.com/maps/dir/${START.lat},${START.lon}/${END.lat},${END.lon}/`;

const PIXEL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');

// Answers for the services. What is not listed here gets no answer at all.
export async function standIn(context) {
  await context.route((url) => url.hostname !== 'localhost', (route) => route.abort());
  const answer = (address, use) => context.route((url) => url.href.startsWith(address), use);
  await answer('https://route-weather-links.', (route) => (route.request().postData() === SHORT_LINK
    ? route.fulfill({ body: FULL_LINK, headers: { 'access-control-allow-origin': '*' } })
    : route.fulfill({ status: 400 })));
  await answer('https://valhalla1.openstreetmap.de/route', (route) => route.fulfill({ json: drive() }));
  // From before the Waffle House to it and past it, and from it onwards: 5 minutes extra.
  await answer('https://valhalla1.openstreetmap.de/sources_to_targets', (route) => route.fulfill({ json: { sources_to_targets: [[{ time: 600 }, { time: 900 }], [{ time: 0 }, { time: 600 }]] } }));
  await answer('https://api.open-meteo.com/', (route) => route.fulfill({ json: forecast(new URL(route.request().url()).searchParams) }));
  await answer('https://api.weather.gov/', (route) => route.fulfill({ json: { features: [] } }));
  await answer('https://tile.openstreetmap.org/', (route) => route.fulfill({ contentType: 'image/png', body: PIXEL }));
  await answer('http://localhost:4173/data/waffle-houses.json', (route) => route.fulfill({ json: [[MIDDLE.lat, MIDDLE.lon, ...WAFFLE_HOUSE.split(', ')]] }));
}

// `hasStop` makes the middle a stop of the link.
export function drive(hasStop = false) {
  const [length, time] = [322, 3 * HOUR];
  const lines = hasStop ? [[START, MIDDLE], [MIDDLE, END]] : [[START, MIDDLE, END]];
  const part = 1 / lines.length;
  return {
    trip: {
      legs: lines.map((line) => ({ shape: encodeLine(line), maneuvers: [{ begin_shape_index: 0, end_shape_index: line.length - 1, time: time * part, length: length * part, street_names: ['Example Highway'] }] })),
      summary: { length, time, has_toll: false, has_highway: true },
    },
  };
}

// The opposite of what the app does to read a line.
export function encodeLine(points) {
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

export function forecast(query, midway = 63) {
  const first = Date.parse('2027-01-10T06:00:00Z') / 1000;
  const time = Array.from({ length: 17 * 24 }, (_, i) => first + i * HOUR);
  const all = (value) => time.map(() => value);
  const isMidway = (lon) => lon > MIDDLE.lon - 0.1 && lon < END.lon - 0.3;
  // After its first point, the same weather is a little warmer and more certain.
  return query.get('longitude').split(',').map((lon, i, lons) => ({ lon, isLater: isMidway(lon) && isMidway(lons[i - 1]) })).map(({ lon, isLater }) => ({
    timezone: 'America/Chicago',
    utc_offset_seconds: -6 * HOUR,
    hourly: {
      time,
      temperature_2m: all(isLater ? 10 : 8),
      precipitation_probability: all(isLater ? 60 : 20),
      weather_code: all(isMidway(lon) ? midway : 1),
      wind_speed_10m: all(10),
      wind_gusts_10m: all(15),
      wind_direction_10m: all(270),
      visibility: all(20000),
      snowfall: all(0),
      is_day: all(1),
    },
  }));
}
