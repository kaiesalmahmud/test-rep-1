// Picks the parks and viewpoints along a drive that are most worth a stop, in the
// United States. The list says how well known each one is, as the number of languages
// in which Wikipedia has a page about it, and which way a viewpoint is open.

import { isSamePlace, placesNear } from './waffles.js';
import { sunAt } from './sun.js';

const FAMOUS = 10; // Languages.
const LONGEST = 1800; // Seconds of detour, or twice that for a famous place.
const NEAR = { famous: 40000, known: 15000, view: 8000 }; // Metres from the route.
const JUST_LEFT = 25000; // Metres. Before this, only a famous place is news to the driver.
const SECONDS_PER_METRE = 0.16; // Of detour, away from the route and back, until it is measured.
const APART = 12000; // Metres of road between two stops.
const MOST = 6;
const MOST_MEASURED = 24; // The service takes one call a second.
const MOST_TOGETHER = 4;
const LINE = 1500; // Points of the route, which is enough to find what is near.
const SOON = 2700; // Seconds that someone would wait for the sun to rise or set.
const HORIZON = -0.833;
const DARK = -6;
// The list has nine ways to look for each, as the bits of a number. A bit is set
// where nothing is in the way of the sun.
const FIRST_WAY = { sunrise: 60, sunset: 236 }; // Degrees from north.
const WAYS = 9;
const BETWEEN = 8; // Degrees.

let list;
export function loadScenic(fetchFn = fetch) {
  list ??= fetchFn('data/scenic.json', { signal: AbortSignal.timeout(20000) }).then(async (response) => {
    if (!response.ok) throw new Error('The list of scenic stops did not load.');
    return (await response.json()).map(([lat, lon, name, fame, sunrise, sunset, detail]) => ({ lat, lon, name, fame, sunrise, sunset, detail }));
  }).catch((error) => {
    list = undefined;
    throw error;
  });
  return list;
}

const isFamous = ({ fame }) => fame >= FAMOUS;
const reach = (place) => NEAR[isFamous(place) ? 'famous' : place.fame ? 'known' : 'view'];
const detourOf = ({ detour, away }) => detour ?? away * SECONDS_PER_METRE;
// How much a place offers for the time it takes.
const worth = (place, bonus = 0) => (Math.max(place.fame, 2) + (place.sunrise || place.sunset ? 3 : 0) + bonus) / (900 + detourOf(place));

// The places whose detour is worth measuring, in driving order, and any in `picks`.
export function scenicNear(points, places, picks = []) {
  const step = Math.ceil(points.length / LINE);
  const line = points.filter((_, i) => i % step === 0 || i === points.length - 1);
  const near = placesNear(line, places, NEAR.famous);
  const picked = near.filter((place) => picks.some((pick) => isSamePlace(pick, place)));
  // A big park is in the list once for each entrance.
  const closest = new Map();
  for (const place of near) {
    if (place.fame && !(closest.get(place.name)?.away <= place.away)) closest.set(place.name, place);
  }
  const good = near
    .filter((place) => place.away <= reach(place) && (isFamous(place) || place.distance >= JUST_LEFT) && (!place.fame || closest.get(place.name) === place))
    .sort((a, b) => worth(b) - worth(a));
  const kept = [];
  for (const place of good) {
    if (kept.length < MOST_MEASURED && kept.filter((other) => isClose(other, place)).length < MOST_TOGETHER) kept.push(place);
  }
  return near.filter((place) => kept.includes(place) || picked.includes(place));
}

function isClose(a, b) {
  return Math.abs(a.distance - b.distance) < APART;
}

// The ones to show, in driving order. Each has what `visit(place)` says about
// getting there. The chosen ones stay, whatever the time.
export function pickScenic(places, visit, isKept = () => false) {
  const all = places.map((place) => ({ place, ...visit(place) }));
  // They are compared by their detours, so nothing is suggested before those are in.
  const isReady = places.every(({ detour }) => detour !== undefined);
  const good = all
    .filter(({ place, sun, isDark }) => isReady && !place.chosen && !isKept(place) && detourOf(place) <= LONGEST * (isFamous(place) ? 2 : 1) && (place.fame || sun || !isDark))
    .map((item) => ({ ...item, worth: worth(item.place, item.sun ? 8 : 0) }))
    .sort((a, b) => b.worth - a.worth);
  const shown = all.filter(({ place }) => place.chosen || isKept(place));
  for (const item of good) {
    // A view of the sun is a reason of its own to stop close to another place.
    if (shown.length < MOST && !shown.some((other) => isClose(other.place, item.place) && Boolean(other.sun) === Boolean(item.sun))) shown.push(item);
  }
  return shown.sort((a, b) => a.place.distance - b.place.distance);
}

// What the sun does when the driver gets to a place, in seconds since 1970, under
// the weather with this `code`. `sun` is there only if it is worth watching.
export function lightAt(place, seconds, code) {
  const height = (time) => sunAt(place, time).height;
  const isDark = height(seconds) < DARK;
  if (code > 2) return { isDark };
  for (const name of ['sunrise', 'sunset']) {
    if (!place[name]) continue;
    const isBefore = (time) => (name === 'sunrise' ? height(time) < HORIZON : height(time) > HORIZON);
    if (!isBefore(seconds)) continue;
    for (let wait = 0; wait <= SOON; wait += 60) {
      if (!isBefore(seconds + wait)) return isOpen(place, name, seconds + wait) ? { isDark, sun: { name, wait } } : { isDark };
    }
  }
  return { isDark };
}

// Whether the land leaves the view open where the sun is on that day.
function isOpen(place, name, seconds) {
  const way = Math.round((sunAt(place, seconds).direction - FIRST_WAY[name]) / BETWEEN);
  return Boolean(place[name] & (1 << Math.min(WAYS - 1, Math.max(0, way))));
}
