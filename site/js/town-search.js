// Finds a US town by what somebody types, and writes two towns as the Google Maps link
// that the rest of the app reads. The whole list is loaded at once, so nothing that is
// typed leaves the device.

import { parseDirectionsLink } from './link.js';

const MOST = 5;
// How well a name fits, times how many people live there, puts Portland in Oregon first.
const WHOLE = 30;
const START = 1;
const LATER_WORD = 0.05;

// Where a trip can start without a name.
export const OWN = { isOwn: true, label: 'Your location' };

// Without what people leave out or write in two ways.
const SHORT = { saint: 'st', fort: 'ft', mount: 'mt' };
const plain = (text) => text.normalize('NFKD').replace(/[\u0300-\u036f'’‘ʻ.]/g, '').toLowerCase()
  .replace(/[\s,-]+/g, ' ').replace(/\b(saint|fort|mount)\b/g, (word) => SHORT[word]).trim();

let list;
// All towns, the largest first. A failed try is not kept.
export function loadTowns(fetchFn = fetch) {
  list ??= fetchFn('data/us-towns.json', { signal: AbortSignal.timeout(20000) }).then(async (response) => {
    if (!response.ok) throw new Error('The list of towns did not load.');
    return readTowns(await response.json());
  }).catch((error) => {
    list = undefined;
    throw error;
  });
  return list;
}

export function readTowns(states) {
  return Object.entries(states).flatMap(([code, { name: state, towns }]) => towns.map(([lat, lon, name, size]) => ({
    lat, lon, name, state, size, label: `${name}, ${code}`, names: [name, `${name} ${code}`, `${name} ${state}`].map(plain),
  }))).sort((a, b) => b.size - a.size);
}

export function searchTowns(towns, text) {
  const words = plain(text);
  if (!words) return [];
  const fit = ({ names }) => {
    if (names.includes(words)) return WHOLE;
    if (names.some((name) => name.startsWith(words))) return START;
    return names[0].includes(` ${words}`) ? LATER_WORD : 0;
  };
  return towns.map((town) => ({ town, points: fit(town) * town.size })).filter(({ points }) => points > 0)
    .sort((a, b) => b.points - a.points).slice(0, MOST).map(({ town }) => town);
}

// Whether the whole name was typed, with or without the state.
export const isNamed = (town, text) => town.names.includes(plain(text));

// The link that Google Maps would give for a drive between two places. It holds their
// positions, so nobody has to be asked for them.
export function townsLink(from, to) {
  const ends = [from, to];
  const names = ends.map(({ isOwn, label }) => (isOwn ? '' : encodeURIComponent(label).replace(/%20/g, '+').replace(/%2C/g, ',')));
  const spots = ends.map(({ isOwn, lat, lon }) => (isOwn ? '!1m0' : `!1m3!2m2!1d${lon}!2d${lat}`)).join('');
  const count = ends.reduce((sum, { isOwn }) => sum + (isOwn ? 1 : 4), 1);
  return `https://www.google.com/maps/dir/${names.join('/')}/data=!4m${count + 1}!4m${count}${spots}!3e0`;
}

// The two ends of a link that `townsLink` made, or null for any other link.
export function townsOf(link) {
  const ends = endsOf(link);
  if (!ends) return null;
  const [from, to] = [ends.from, ends.to].map((stop) => (stop.name === OWN.label ? OWN : { label: stop.name, lat: stop.lat, lon: stop.lon }));
  return townsLink(from, to) === link ? { from, to } : null;
}

// Where a link starts and ends, and how many stops are in between, or null if it cannot be
// read. A start at the viewer's own position is named, not looked up.
export function endsOf(link) {
  try {
    const { stops } = parseDirectionsLink(link, { lat: 0, lon: 0 });
    return { from: stops[0], to: stops.at(-1), between: stops.length - 2 };
  } catch {
    return null;
  }
}
