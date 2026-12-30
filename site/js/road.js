// Puts everything met on a drive in order, on a road under a changing sky.

import { sunAt } from './sun.js';
import { SNOWY } from './weather.js';
import { weatherStretches } from './stretches.js';

const MOST_WAFFLES = 3; // In a row, before they fold into one line.
const ORDER = ['weather', 'stop', 'state', 'zone', 'turn', 'alert', 'dark', 'glare', 'scenic', 'waffle']; // For things at the same moment.

// Text is dark on every day color and white on every night one, so each keeps
// enough contrast.
const NOON = { clear: '#bfe0f2', cloudy: '#cfdbe1', rough: '#a3b3be' };
const GLOW = [[0, '#ee8a4e'], [5, '#f5ba5c'], [10, '#f5d58c'], [18, '#d5e2e6'], [25, NOON.clear]]; // By the sun's height, in degrees.
const NIGHT = [[-12, '#10142f'], [-6, '#232757'], [0, '#45407a']];

// The rows from start to finish. Each has the time and distance of the moment,
// `isDay`, the colors of the `sky` at its top and bottom, those `skyBetween` at the
// forecasts before the next row (`down` is how far down the row, in percent), the
// `night` beyond a sunrise or sunset, and the road's `surface`. A row of weather holds all
// the `points` with the same forecast, and stands where the first one is.
export function roadRows({ forecasts, light, alerts, waffles, scenic = [], stops = [], lines = [], zones = [] }) {
  const [first, last] = [forecasts[0], forecasts.at(-1)];
  const on = ({ time, distance, lat, lon }) => ({ time, distance, lat, lon });
  const weather = (points) => ({ kind: 'weather', forecast: points[0], points, ...on(points[0]) });
  const events = [
    ...weatherStretches(forecasts).slice(1, -1).map(weather),
    ...stops.map((stop) => ({ kind: 'stop', stop, ...on(stop) })),
    ...lines.map((line) => ({ kind: 'state', line, ...on(line) })),
    ...zones.map((zone) => ({ kind: 'zone', zone, ...on(zone) })),
    ...light.turns.map(({ name, at }) => ({ kind: 'turn', name, ...on(at) })),
    ...alerts.map((alert) => ({ kind: 'alert', alert, ...on(alert.stretches[0].from) })),
    ...['dark', 'glare'].flatMap((kind) => light[kind].map(({ from, to }) => ({ kind, to, ...on(from) }))),
    ...scenic.map((stop) => ({ kind: 'scenic', stop, ...on(stop) })),
    ...waffles.map((waffle) => ({ kind: 'waffle', waffle, ...on(waffle) })),
  ].sort((a, b) => a.time - b.time || ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind));
  const rows = foldWaffles([weather([first]), ...events, weather([last])]);

  let isDay = light.startsLight;
  let current = first;
  for (const row of rows) {
    if (row.kind === 'weather') current = row.forecast;
    // The sun is up in both of these rows, and the horizon is their edge.
    if (row.kind === 'turn') isDay = true;
    const nearest = forecasts.reduce((a, b) => (Math.abs(b.time - row.time) < Math.abs(a.time - row.time) ? b : a));
    Object.assign(row, { isDay, surface: current.newSnow >= SNOWY ? 'white' : surfaceFor(current.code), sky: skyAt(sunAt(row, first.arrival + row.time).height, nearest.code, isDay) });
    if (row.kind === 'turn') isDay = row.name === 'Sunrise';
  }
  rows.forEach((row, i) => {
    const next = rows[i + 1];
    const isDayAfter = row.kind === 'turn' ? row.name === 'Sunrise' : row.isDay;
    row.skyBetween = !next ? [] : forecasts
      .filter(({ time }) => time > row.time && time < next.time)
      .map((point) => ({
        distance: point.distance,
        down: (100 * (point.distance - row.distance)) / (next.distance - row.distance || 1),
        sky: skyAt(sunAt(point, first.arrival + point.time).height, point.code, isDayAfter),
      }));
    // The next row is not in the same light across a horizon, so the sky stays as it was.
    if (next?.isDay === row.isDay) row.skyAfter = next.sky;
    else row.skyAfter = (row.kind !== 'turn' && row.skyBetween.at(-1)?.sky) || row.sky;
    // The night on the other side of the horizon.
    if (row.kind === 'turn') {
      const beyond = row.name === 'Sunrise' ? rows[i - 1] : next;
      // In a short northern night, that can be the other horizon, which is by day.
      if (beyond.kind === 'turn') row.night = skyAt(sunAt(row, first.arrival + row.time).height, 0, false);
      else row.night = row.name === 'Sunrise' ? beyond.skyAfter : beyond.sky;
    }
  });
  return rows;
}

// The colors from the top of a row to its bottom, for a gradient in CSS. The row of a
// sunrise or sunset keeps the light of the day, so that it stays easy to read.
export function skiesOf({ kind, sky, skyBetween, skyAfter }) {
  const between = kind === 'turn' ? [] : skyBetween.map((point) => `${point.sky} ${Math.round(point.down)}%`);
  return [sky, ...between, skyAfter].join(', ');
}

function foldWaffles(rows) {
  const runs = [];
  for (const row of rows) {
    if (row.kind === 'waffle' && runs.at(-1)?.[0].kind === 'waffle') runs.at(-1).push(row);
    else runs.push([row]);
  }
  return runs.flatMap((run) => (run.length > MOST_WAFFLES ? [{ ...run[0], kind: 'waffles', waffles: run.map(({ waffle }) => waffle), to: run.at(-1) }] : run));
}

// What the weather leaves on the road, from the forecast's code.
export function surfaceFor(code) {
  if ([48, 56, 57, 66, 67, 85, 86].includes(code) || (code >= 71 && code <= 77)) return 'white';
  return code >= 51 ? 'wet' : 'dry';
}

// The color of the sky for the sun's height in degrees and the forecast's code.
export function skyAt(height, code, isDay) {
  if (!isDay) return blend(NIGHT, height);
  if (code >= 45) return NOON.rough;
  return code === 3 ? NOON.cloudy : blend(GLOW, height);
}

// The color at a height, between the steps around it.
function blend(steps, height) {
  const above = steps.findIndex(([step]) => step >= height);
  if (above === 0) return steps[0][1];
  if (above === -1) return steps.at(-1)[1];
  const [[low, from], [high, to]] = [steps[above - 1], steps[above]];
  const part = (height - low) / (high - low);
  const channel = (color, i) => parseInt(color.slice(i, i + 2), 16);
  return `#${[1, 3, 5].map((i) => Math.round(channel(from, i) + (channel(to, i) - channel(from, i)) * part).toString(16).padStart(2, '0')).join('')}`;
}
