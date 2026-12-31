// Picks which weather markers fit on the map without overlapping, and what the
// line of the route shows.

import { UNSURE } from './weather.js';

export const MARKER_SIZE = 32;
export const MIN_MARKER_GAP = MARKER_SIZE + 4;

// Returns the indices of markers that stay visible at the current pixel
// positions. Higher risk levels are placed first so they are the last to be
// hidden; within the same level, the start and end stay visible.
export function visibleMarkers(points, project, minGap = MIN_MARKER_GAP) {
  const last = points.length - 1;
  const placed = points.map((point, index) => ({
    index,
    level: point.level,
    isEnd: index === 0 || index === last,
    pos: project(point),
  }));
  placed.sort((a, b) => (b.level - a.level) || (b.isEnd - a.isEnd) || (a.index - b.index));

  const kept = [];
  for (const candidate of placed) {
    const overlaps = kept.some((other) => (
      Math.abs(candidate.pos.x - other.pos.x) < minGap
      && Math.abs(candidate.pos.y - other.pos.y) < minGap
    ));
    if (!overlaps) kept.push(candidate);
  }
  return new Set(kept.map((item) => item.index));
}

// The names of the colors of the line, by level.
export const COLORS = new Map([[0, 'fine'], [UNSURE, 'unsure'], [1, 'care'], [2, 'hazard']]);

// The pieces of the line with their level, from one place to the next. A rough forecast
// counts up to the ones before and after it, and an official alert where it covers the
// road.
export function lineStretches(forecasts, alerts = []) {
  const covers = alerts.flatMap(({ level, stretches }) => stretches.map(({ from, to }) => ({ level, from, to })));
  const isInside = ({ time }) => time > forecasts[0].time && time < forecasts.at(-1).time;
  const ends = [...forecasts, ...covers.flatMap(({ from, to }) => [from, to]).filter(isInside)].sort((a, b) => a.time - b.time);
  const pieces = [];
  ends.slice(1).forEach((to, i) => {
    const from = ends[i];
    if (to.time === from.time) return;
    const next = forecasts.findIndex(({ time }) => time >= to.time);
    // An alert known only for one place has no length, so it counts like a rough
    // forecast there: up to the forecasts around it.
    const isCovered = (alert) => (alert.from.time === alert.to.time
      ? alert.from.time >= forecasts[next - 1].time && alert.from.time <= forecasts[next].time
      : alert.from.time < to.time && alert.to.time > from.time);
    const level = Math.max(forecasts[next - 1].level, forecasts[next].level, ...covers.filter(isCovered).map((alert) => alert.level));
    if (pieces.at(-1)?.level === level) pieces.at(-1).to = to;
    else pieces.push({ from, to, level });
  });
  return pieces;
}

// The names of the colors that the line has on this trip.
export function lineKey(pieces, { dark, glare }) {
  const levels = pieces.map(({ level }) => level);
  return [...[...COLORS].filter(([level]) => levels.includes(level)).map(([, name]) => name), ...(glare.length ? ['glare'] : []), ...(dark.length ? ['night'] : [])];
}
