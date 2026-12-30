// Works out where a drive is in the dark, and where a low sun is straight ahead.

import { headingFrom } from './route.js';

const STEP = 60; // Seconds between the places looked at.
const SUNSET = -0.833; // Degrees, when the top of the sun meets the horizon.
export const DARK = -6; // Civil twilight ends, and unlit roads need headlights to be seen.
const LOW = 15; // Above this, a sun visor does the job.
const AHEAD = 25; // Degrees to either side of the way the road goes.
const SHORTEST = 300; // Seconds of glare worth telling.
const BEND = 120; // Seconds a road may turn away from the sun within one stretch.

const rad = Math.PI / 180;
const sin = (degrees) => Math.sin(degrees * rad);
const cos = (degrees) => Math.cos(degrees * rad);

// Where the sun stands, in degrees above the horizon and clockwise from north.
// The Astronomical Almanac's short formula, good to a small part of a degree.
export function sunAt({ lat, lon }, seconds) {
  const days = seconds / 86400 - 10957.5;
  const anomaly = 357.529 + 0.98560028 * days;
  const longitude = 280.459 + 0.98564736 * days + 1.915 * sin(anomaly) + 0.02 * sin(2 * anomaly);
  const tilt = 23.439 - 0.00000036 * days;
  const ascension = Math.atan2(cos(tilt) * sin(longitude), cos(longitude)) / rad;
  const declination = Math.asin(sin(tilt) * sin(longitude)) / rad;
  const hour = 280.46061837 + 360.98564736629 * days + lon - ascension;
  const height = Math.asin(sin(lat) * sin(declination) + cos(lat) * cos(declination) * cos(hour)) / rad;
  const direction = Math.atan2(-sin(hour) * cos(declination), sin(declination) * cos(lat) - cos(declination) * sin(lat) * cos(hour)) / rad;
  return { height, direction: (direction + 360) % 360 };
}

// The dark and glaring stretches of a drive, and the sunrises and sunsets met
// on it. `forecasts` say when it starts and where clouds hide the sun.
export function lightAlong(points, forecasts) {
  const places = everyMinute(points);
  const looks = places.map((place, i) => {
    const { height, direction } = sunAt(place, forecasts[0].arrival + place.time);
    const { code } = nearest(forecasts, place.time);
    const turn = Math.abs(((direction - headingAt(places, i) + 540) % 360) - 180);
    const isMoving = places[i + 1]?.distance !== place.distance;
    return { place, height, seconds: (places[i + 1] ?? place).time - place.time, isDark: height < DARK, isGlaring: isMoving && height > SUNSET && height < LOW && turn <= AHEAD && code <= 2 };
  });
  const turns = looks.slice(1).flatMap(({ place, height }, i) => {
    const wasUp = looks[i].height > SUNSET;
    return wasUp === height > SUNSET ? [] : [{ name: wasUp ? 'Sunset' : 'Sunrise', at: place }];
  });
  return {
    // A single minute at either end has no length to show.
    dark: stretches(looks, ({ isDark }) => isDark).filter(({ from, to }) => to.time > from.time),
    glare: stretches(looks, ({ isGlaring }) => isGlaring, BEND).filter(({ seconds }) => seconds >= SHORTEST),
    turns,
    startsLight: looks[0].height > SUNSET,
  };
}

function nearest(forecasts, time) {
  return forecasts.reduce((a, b) => (Math.abs(b.time - time) < Math.abs(a.time - time) ? b : a));
}

function everyMinute(points) {
  const { time: duration } = points.at(-1);
  const places = [];
  let i = 1;
  for (let time = 0; time < duration; time += STEP) {
    while (points[i].time < time) i += 1;
    const [from, to] = [points[i - 1], points[i]];
    const part = (time - from.time) / (to.time - from.time || 1);
    const mix = (name) => from[name] + (to[name] - from[name]) * part;
    places.push({ lat: mix('lat'), lon: mix('lon'), time, distance: mix('distance') });
  }
  return [...places, points.at(-1)];
}

// The way the road goes over the next minute, or the last one at the end.
function headingAt(places, i) {
  const [from, to] = i < places.length - 1 ? [places[i], places[i + 1]] : [places[i - 1] ?? places[i], places[i]];
  return headingFrom(from, to);
}

// Runs of places that pass the test, joined across gaps of up to `gap` seconds.
// `seconds` is the time from each place that passed to the next.
function stretches(looks, test, gap = 0) {
  const found = [];
  let last = -1;
  looks.forEach((look, i) => {
    if (!test(look)) return;
    const { place, seconds } = look;
    if (found.length && (i === last + 1 || place.time - found.at(-1).to.time <= gap)) Object.assign(found.at(-1), { to: place, seconds: found.at(-1).seconds + seconds });
    else found.push({ from: place, to: place, seconds });
    last = i;
  });
  return found;
}
