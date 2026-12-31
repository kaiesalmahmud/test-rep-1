// Finds the Waffle Houses along a route. Also what every kind of place to stop at
// needs: which are near, how long the detours take, and a Google Maps link.

import { metresBetween } from './route.js';

const NEAR = 5000; // metres from the route
const RUN_UP = 8000; // metres of route before and after, to leave and rejoin it, or more
const RUN_UP_SHARE = 1.6; // for a place that is far away
const BATCH = 9; // the service takes 10 starts by 10 ends
const SPAN = 60000; // metres of route in one batch, since it refuses long ones
const PAUSE = 1000; // it asks for one call a second
const METRES_PER_DEGREE = 111195;
let queue = Promise.resolve();
export const MAX_STOPS = 9; // what a Google Maps link can hold

export async function loadWaffleHouses(fetchFn = fetch) {
  const response = await fetchFn('data/waffle-houses.json', { signal: AbortSignal.timeout(20000) });
  if (!response.ok) throw new Error('The list of Waffle Houses did not load.');
  // Hours are left out for the usual 24, and null if not known.
  return (await response.json()).map(([lat, lon, address, city, state, hours = '24 hours']) => ({ lat, lon, address, city, state, hours }));
}

// The places close to the line, in driving order, with the time and distance at
// which the route passes them, and how far `away` that is.
export function placesNear(points, places, within = NEAR) {
  const near = [];
  for (const place of places) {
    const passed = nearestOnRoute(points, place, within);
    if (passed) near.push({ ...place, ...passed });
  }
  return near.sort((a, b) => a.distance - b.distance);
}

function nearestOnRoute(points, { lat, lon }, within) {
  const perLon = METRES_PER_DEGREE * Math.cos((lat * Math.PI) / 180);
  let best = null;
  let closest = within;
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1], points[i]];
    // Flat metres from the place, which is close enough over short distances.
    const ay = (a.lat - lat) * METRES_PER_DEGREE;
    const by = (b.lat - lat) * METRES_PER_DEGREE;
    if ((ay > closest && by > closest) || (ay < -closest && by < -closest)) continue;
    const ax = (a.lon - lon) * perLon;
    const bx = (b.lon - lon) * perLon;
    if ((ax > closest && bx > closest) || (ax < -closest && bx < -closest)) continue;
    const [dx, dy] = [bx - ax, by - ay];
    const share = Math.min(1, Math.max(0, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1)));
    const away = Math.hypot(ax + share * dx, ay + share * dy);
    if (away <= closest) {
      closest = away;
      best = { time: a.time + share * (b.time - a.time), distance: a.distance + share * (b.distance - a.distance), away };
    }
  }
  return best;
}

// Calls `found(place, seconds)` for each place as its detour becomes known, with
// null for one that cannot be measured. A new list waits for an earlier one, so
// the service never gets two calls at once.
export function measureDetours(points, near, avoid, found, isWanted = () => true, fetchFn = fetch, pause = PAUSE) {
  queue = queue.catch(() => {}).then(() => measureEach(points, near, avoid, found, isWanted, fetchFn, pause));
  return queue;
}

async function measureEach(points, near, avoid, found, isWanted, fetchFn, pause) {
  for (const batch of inBatches(near)) {
    if (!isWanted()) return;
    const detours = await askDetours(points, batch, avoid, fetchFn).catch(() => []);
    if (isWanted()) batch.forEach((place, i) => found(place, detours[i] ?? null));
    await new Promise((resolve) => setTimeout(resolve, pause));
  }
}

function inBatches(near) {
  const batches = [];
  for (const place of near) {
    const batch = batches.at(-1);
    if (batch && batch.length < BATCH && place.distance - batch[0].distance <= SPAN) batch.push(place);
    else batches.push([place]);
  }
  return batches;
}

// Driving from a point before the places to one after them, by way of each
// place, compared with driving straight on.
async function askDetours(points, batch, avoid, fetchFn) {
  const runUp = Math.max(RUN_UP, ...batch.map(({ away }) => away * RUN_UP_SHARE));
  const before = points.findLast((point) => point.distance <= batch[0].distance - runUp) ?? points[0];
  const after = points.find((point) => point.distance >= batch.at(-1).distance + runUp) ?? points.at(-1);
  const at = ({ lat, lon }) => ({ lat, lon });
  const question = {
    sources: [before, ...batch].map(at),
    targets: [...batch, after].map(at),
    costing: 'auto',
    costing_options: { auto: Object.fromEntries(avoid.map((road) => [`use_${road}`, 0])) },
  };
  const url = `https://valhalla1.openstreetmap.de/sources_to_targets?json=${encodeURIComponent(JSON.stringify(question))}`;
  const response = await fetchFn(url, { signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error('No answer from Valhalla');
  const times = (await response.json()).sources_to_targets;
  const time = (from, to) => times[from]?.[to]?.time ?? NaN;
  const straight = time(0, batch.length);
  return batch.map((_, i) => {
    const extra = time(0, i) + time(i + 1, batch.length) - straight;
    return Number.isFinite(extra) ? Math.max(0, extra) : null;
  });
}

// A new list may have moved a place a little.
export function isSamePlace(a, b) {
  return metresFrom(a, b) < 50;
}

// Ticks the places that were chosen before, wherever the list now has them. Each
// pick is one place, the closest one.
export function choosePlaces(places, picks) {
  for (const pick of picks) {
    const [place] = places.filter((other) => !other.chosen && isSamePlace(pick, other)).sort((a, b) => metresFrom(pick, a) - metresFrom(pick, b));
    if (place) Object.assign(place, { chosen: true, stay: pick.stay });
  }
}

// The detours together, and how many are left out because they are not known.
export function extraDriving(chosen) {
  const known = chosen.filter(({ detour }) => Number.isFinite(detour));
  return { seconds: known.reduce((total, { detour }) => total + detour, 0), unknown: chosen.length - known.length };
}

// A Google Maps link for the trip with the chosen places added where the route
// passes them. Every parameter, `avoid` included, is described at
// https://developers.google.com/maps/documentation/urls/get-started
export function planLink(stops, points, chosen, avoid) {
  const between = stops.slice(1, -1);
  let reached = 0;
  const own = between.map((stop) => {
    // The trip's own stops keep their order, even if the route doubles back.
    const ahead = points.filter((point) => point.distance >= reached);
    reached = ahead.reduce((a, b) => (metresFrom(stop, b) < metresFrom(stop, a) ? b : a)).distance;
    return { name: nameStop(stop), distance: reached };
  });
  // A park has several entrances, so only its position says which one is meant.
  const added = chosen.map((place) => ({ name: place.address ? `Waffle House, ${place.address}, ${place.city}, ${place.state}` : `${place.lat},${place.lon}`, distance: place.distance }));
  const waypoints = [...own, ...added].sort((a, b) => a.distance - b.distance);
  const query = new URLSearchParams({
    api: 1,
    origin: nameStop(stops[0]),
    destination: nameStop(stops.at(-1)),
    waypoints: waypoints.map(({ name }) => name).join('|'),
    travelmode: 'driving',
  });
  if (avoid.length) query.set('avoid', avoid.join());
  return `https://www.google.com/maps/dir/?${query}`;
}

function metresFrom(stop, point) {
  return metresBetween([stop.lon, stop.lat], [point.lon, point.lat]);
}

function nameStop({ name, lat, lon }) {
  return name === 'Your location' ? `${lat},${lon}` : name;
}
