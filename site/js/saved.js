// Keeps trips on this device, each with its last forecast, for a drive without
// a signal. Nothing here leaves the browser.

const KEY = 'trips';
const MOST = 10; // Each takes up to about 100 kB, and browsers allow about 5 MB.
const POINTS = 600; // Enough for the line on the map.
const FOREVER = 1e15; // Stands for Infinity, which JSON cannot hold.

export function listTrips(storage) {
  try {
    const trips = JSON.parse(storage.getItem(KEY), (_, value) => (value === FOREVER ? Infinity : value));
    return Array.isArray(trips) ? trips : [];
  } catch {
    return [];
  }
}

// The newest comes first, and pushes out the oldest of too many. Fails if the
// browser has no room or keeps nothing.
export function saveTrip(storage, trip) {
  write(storage, [trip, ...listTrips(storage).filter(({ id }) => id !== trip.id)].slice(0, MOST));
}

// The same trip in the same place of the list. Does nothing if it is not saved.
export function updateTrip(storage, trip) {
  const trips = listTrips(storage);
  if (trips.some(({ id }) => id === trip.id)) write(storage, trips.map((other) => (other.id === trip.id ? trip : other)));
}

export function removeTrip(storage, id) {
  write(storage, listTrips(storage).filter((trip) => trip.id !== id));
}

function write(storage, trips) {
  storage.setItem(KEY, JSON.stringify(trips, (_, value) => (value === Infinity ? FOREVER : value)));
}

// What it takes to show a trip again without asking any service, with the
// chosen Waffle Houses and scenic stops if those are on.
export function snapshotOf({ link, stops, route, mode, avoid, forecasts, pauses, official, isUnderWay }, hasWaffles, hasScenic) {
  const { points, waffles = [], picks, scenic = [], scenicPicks, ...rest } = route;
  const isChosen = ({ chosen }) => chosen;
  const step = Math.ceil(points.length / POINTS);
  const line = points.filter((_, i) => i % step === 0 || i === points.length - 1);
  return { link, stops, mode, avoid, forecasts, pauses, official, isUnderWay, route: { ...rest, points: line, waffles: hasWaffles ? waffles.filter(isChosen) : [], scenic: hasScenic ? scenic.filter(isChosen) : [] } };
}
