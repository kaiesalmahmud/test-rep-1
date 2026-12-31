// Keeps trips on this device, each with its last forecast, for a drive without
// a signal. Nothing here leaves the browser.

const KEY = 'trips';
const LAST = 'last';
const LEFT = 'left';
const MOST = 10; // Each takes up to about 100 kB, and browsers allow about 5 MB.
const POINTS = 600; // Enough for the line on the map.
const FOREVER = 1e15; // Stands for Infinity, which JSON cannot hold.

export function listTrips(storage) {
  try {
    const trips = read(storage, KEY);
    return Array.isArray(trips) ? trips : [];
  } catch {
    return [];
  }
}

// The newest comes first, and pushes out the oldest of too many. Fails if the
// browser has no room or keeps nothing.
export function saveTrip(storage, trip) {
  write(storage, KEY, [trip, ...listTrips(storage).filter(({ id }) => id !== trip.id)].slice(0, MOST));
}

// The one that goes when this trip is saved. Null if there is room, or if this one
// is in the list already.
export function tripToGo(storage, id) {
  const trips = listTrips(storage);
  return trips.length < MOST || trips.some((trip) => trip.id === id) ? null : trips.at(-1);
}

// The same trip in the same place of the list. Does nothing if it is not saved.
export function updateTrip(storage, trip) {
  const trips = listTrips(storage);
  if (trips.some(({ id }) => id === trip.id)) write(storage, KEY, trips.map((other) => (other.id === trip.id ? trip : other)));
}

export function removeTrip(storage, id) {
  write(storage, KEY, listTrips(storage).filter((trip) => trip.id !== id));
}

// The trip on show, for when the browser loads the page again. It belongs in storage
// that ends with the browser tab, since nobody asked to save it. Null if there is none.
export function lastTrip(storage) {
  return readOne(storage, LAST);
}

export function keepLast(storage, trip) {
  write(storage, LAST, trip);
}

// For when no trip is on show any more.
export function dropLast(storage) {
  storage.removeItem(LAST);
}

// The trip that was left for the first page, to go back to. Null if there is none.
export function leftTrip(storage) {
  return readOne(storage, LEFT);
}

// Null forgets the trip that was left.
export function keepLeft(storage, trip) {
  storage.removeItem(LEFT);
  if (trip) write(storage, LEFT, trip);
}

function readOne(storage, key) {
  try {
    const trip = read(storage, key);
    return typeof trip?.hash === 'string' ? trip : null;
  } catch {
    return null;
  }
}

function read(storage, key) {
  return JSON.parse(storage.getItem(key), (_, value) => (value === FOREVER ? Infinity : value));
}

function write(storage, key, content) {
  const text = JSON.stringify(content, (_, value) => (value === Infinity ? FOREVER : value));
  if (storage.getItem(key) !== text) storage.setItem(key, text);
}

// What it takes to show a trip again without asking any service, with the
// chosen Waffle Houses and scenic stops if those are on.
export function snapshotOf({ link, stops, route, mode, avoid, forecasts, fetched, pauses, official, isUnderWay }, hasWaffles, hasScenic) {
  const { points, waffles = [], picks, scenic = [], scenicPicks, ...rest } = route;
  const isChosen = ({ chosen }) => chosen;
  const step = Math.ceil(points.length / POINTS);
  const line = points.filter((_, i) => i % step === 0 || i === points.length - 1);
  return { link, stops, mode, avoid, forecasts, fetched, pauses, official: official?.isPending ? { ...official, isPending: false } : official, isUnderWay, route: { ...rest, points: line, waffles: hasWaffles ? waffles.filter(isChosen) : [], scenic: hasScenic ? scenic.filter(isChosen) : [] } };
}
