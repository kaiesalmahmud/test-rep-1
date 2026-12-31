// Joins forecasts in a row that say the same, so that the road tells them once.

import { SIDE, POOR_VIEW, SNOWY, WINDY } from './weather.js';

// Lists of forecasts in order. The start and the arrival stay on their own.
export function weatherStretches(forecasts) {
  const stretches = [];
  forecasts.forEach((point, i) => {
    const isEnd = i === 0 || i === forecasts.length - 1;
    if (i > 1 && !isEnd && isSame(stretches.at(-1)[0], point)) stretches.at(-1).push(point);
    else stretches.push([point]);
  });
  return stretches;
}

// The same weather, by day or by night, with the same dangers and the same gaps. The temperature may
// differ, since the row can give a range.
function isSame(a, b) {
  const traits = ({ label, icon, level, gusts = 0, sideGusts = 0, visibility = Infinity, newSnow = 0, unknown }) => [label, icon, level, gusts >= WINDY, sideGusts >= SIDE, visibility < POOR_VIEW, newSnow >= SNOWY, level === 0 && unknown].join();
  return traits(a) === traits(b);
}

// One forecast for all of them, with the worst value of each kind, or null if none is known.
export function worstValues(points) {
  const most = (name) => {
    const known = points.map((point) => point[name]).filter(Number.isFinite);
    return known.length ? Math.max(...known) : null;
  };
  return {
    ...points[0],
    rainChance: most('rainChance'),
    wind: most('wind'),
    gusts: most('gusts'),
    sideGusts: most('sideGusts'),
    newSnow: most('newSnow'),
    visibility: Math.min(...points.map(({ visibility }) => visibility ?? Infinity)),
  };
}

// The lowest and highest temperature that are known, such as “39 to 45°F”.
export function nameTemperatures(points, units) {
  const all = points.map(({ temperature }) => temperature).filter(Number.isFinite);
  if (!all.length) return '';
  const [low, high] = [Math.min(...all), Math.max(...all)].map(units.temperature);
  return low === high ? low : `${low.replace(/°.$/, '')} to ${high}`;
}
