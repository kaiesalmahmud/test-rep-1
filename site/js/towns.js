// Finds a well-known town near each point, one at a time to go easy on Photon.

import { metresBetween } from './route.js';

const RADIUS = 50; // km
const MAX_FAILURES = 3;
// How many times further away a bigger place may be and still be the better name.
const SIZES = { city: 5, town: 2, village: 1, hamlet: 0.5 };

const known = new Map();
let queue = Promise.resolve();

// Calls `found(point, name)` as names arrive, until `isWanted()` says to stop.
// A new trip waits for the lookup that an earlier one still has open.
export function nameTowns(points, found, isWanted = () => true, fetchFn = fetch) {
  queue = queue.then(() => nameEach(points, found, isWanted, fetchFn));
  return queue;
}

async function nameEach(points, found, isWanted, fetchFn) {
  let failures = 0;
  for (const point of points) {
    if (!isWanted() || failures === MAX_FAILURES) return;
    try {
      const name = await findTown(point, fetchFn);
      failures = 0;
      if (name && isWanted()) found(point, name);
    } catch {
      // The distance alone still says where the point is.
      failures += 1;
    }
  }
}

async function findTown({ lat, lon }, fetchFn) {
  const place = `lat=${lat.toFixed(3)}&lon=${lon.toFixed(3)}`;
  if (!known.has(place)) {
    const response = await fetchFn(`https://photon.komoot.io/reverse?${place}&layer=city&radius=${RADIUS}&limit=10&lang=en`, { signal: AbortSignal.timeout(8000) });
    if (!response.ok) throw new Error('No answer from Photon');
    known.set(place, pickTown([lon, lat], (await response.json()).features));
  }
  return known.get(place);
}

function pickTown(from, features) {
  const rate = ({ properties, geometry }) => metresBetween(from, geometry.coordinates) / SIZES[properties.osm_value];
  const towns = features.filter(({ properties }) => properties.name && properties.osm_value in SIZES);
  return towns.sort((a, b) => rate(a) - rate(b))[0]?.properties.name ?? null;
}
