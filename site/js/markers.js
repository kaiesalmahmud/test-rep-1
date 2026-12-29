// Picks which weather markers fit on the map without overlapping, and what the
// line of the route shows.

export const MARKER_SIZE = 32;
export const MIN_MARKER_GAP = MARKER_SIZE + 4;

// The weather stands beside the road, so that the names of cities on it can be read.
export const WEATHER_SIZE = 26;
// From the line to the middle of the sign. Names are wider than they are high.
export const ASIDE = { up: 30, right: 44 };

// The direction from the line to its signs, in pixels: up for a route that mostly
// goes sideways, and otherwise to the right.
export function sideOf(positions) {
  const [width, height] = ['x', 'y'].map((axis) => {
    const all = positions.map((position) => position[axis]);
    return all.reduce((most, one) => Math.max(most, one), -Infinity) - all.reduce((least, one) => Math.min(least, one), Infinity);
  });
  return width >= height ? { x: 0, y: -ASIDE.up } : { x: ASIDE.right, y: 0 };
}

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

const COLORS = ['fine', 'care', 'hazard'];

// The level of each part of the line, between one forecast and the next.
export function lineLevels(forecasts) {
  return forecasts.slice(1).map(({ level }, i) => Math.max(forecasts[i].level, level));
}

// The names of the colors that the line has on this trip.
export function lineKey(forecasts, { dark, glare }) {
  const levels = lineLevels(forecasts);
  return [...COLORS.filter((_, level) => levels.includes(level)), ...(glare.length ? ['glare'] : []), ...(dark.length ? ['night'] : [])];
}
