// Finds a well-known town near each point, in the list in `data/towns/`. The list
// is cut into squares, so a trip loads only the ones it passes.

import { metresBetween } from './route.js';

const RADIUS = 50000; // metres
const SQUARE = 10; // degrees
const MARGIN = RADIUS / 111000; // degrees of latitude
// A bigger town may be further away and still be the better name. At this power,
// one of 100,000 people wins up to 2.5 times as far away as one of 5,000.
const POWER = 0.3;
// Any closer is as good as there. The list has city districts too, and this lets
// the city win from them.
const THERE = 8000; // metres

const squares = new Map();

// The name of the file with the towns around a place, such as `30_-90`.
export function squareOf(lat, lon) {
  const start = (degrees) => Math.floor(degrees / SQUARE) * SQUARE;
  return `${start(lat)}_${start(((lon + 540) % 360) - 180)}`;
}

// Calls `found(point, name)` for each point with a town near it, as the squares
// load, unless `isWanted()` says that the trip is no longer shown.
export async function nameTowns(points, found, isWanted = () => true, fetchFn = fetch) {
  await Promise.all(points.map(async (point) => {
    // Without a name, the distance alone still says where the point is.
    const name = await findTown(point, fetchFn).catch(() => null);
    if (name && isWanted()) found(point, name);
  }));
}

async function findTown({ lat, lon }, fetchFn) {
  const aside = MARGIN / Math.cos((lat * Math.PI) / 180);
  const around = [-MARGIN, MARGIN].flatMap((up) => [-aside, aside].map((right) => squareOf(lat + up, lon + right)));
  const towns = (await Promise.all([...new Set(around)].map((square) => loadSquare(square, fetchFn)))).flat();
  let best = null;
  let lowest = Infinity;
  for (const [townLat, townLon, name, thousands] of towns) {
    if (Math.abs(townLat - lat) > MARGIN) continue;
    const away = metresBetween([lon, lat], [townLon, townLat]);
    const rate = Math.max(away, THERE) / thousands ** POWER;
    if (away <= RADIUS && rate < lowest) {
      lowest = rate;
      best = name;
    }
  }
  return best;
}

function loadSquare(square, fetchFn) {
  if (!squares.has(square)) {
    const loading = readSquare(square, fetchFn);
    squares.set(square, loading);
    // Forgotten if it fails, so that the next trip tries again.
    loading.catch(() => squares.delete(square));
  }
  return squares.get(square);
}

async function readSquare(square, fetchFn) {
  const response = await fetchFn(`data/towns/${square}.json`, { signal: AbortSignal.timeout(20000) });
  // A square without towns, such as open sea, has no file.
  if (response.status === 404) return [];
  if (!response.ok) throw new Error('The list of towns did not load.');
  return response.json();
}
