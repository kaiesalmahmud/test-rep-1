// Reads the stops out of a Google Maps directions link.

const MODES = ['driving', 'bicycling', 'walking', 'transit'];
const AVOIDABLE = ['highways', 'tolls'];
const MOST_PLACES = 20; // Each can take a question to the place search.

export class LinkError extends Error {}

const SHORT_WORKS = 'The short link that starts with maps.app.goo.gl works.';
const HOW_TO_GET = `In Google Maps, open Directions, then tap Share, then Copy link. ${SHORT_WORKS}`;

// Only the start is missing, so the viewer's own position can stand in for it.
export class MissingStartError extends LinkError {}

// `position` is where to start if the link starts from “Your location”.
export function parseDirectionsLink(text, position) {
  let url;
  try {
    // Shared text often has words around the link.
    url = new URL(text.match(/https?:\/\/\S+/)?.[0] ?? `https://${text.trim()}`);
  } catch {
    throw new LinkError(`${HOW_TO_GET} This text is not a link.`);
  }
  if (url.hostname === 'maps.app.goo.gl') {
    throw new LinkError('Open the link in a browser, wait for the map, then copy the full address from the address bar. This short link could not be read here.');
  }
  if (/(^|\.)goo\.gl$/.test(url.hostname)) {
    throw new LinkError(`${HOW_TO_GET} Short links of another kind do not.`);
  }
  const isGoogle = /(^|\.)google(\.[a-z]{2,3}){1,2}$/.test(url.hostname);
  const place = isGoogle ? findPlace(url) : null;
  if (place) {
    if (position) return { stops: [{ name: 'Your location', ...position }, place], mode: 'driving', avoid: [] };
    throw new MissingStartError(`This link is for one place, ${place.name}. Use your current position as the start. For another start, open Directions in Google Maps first, then share that.`);
  }
  const older = url.searchParams.has('daddr') && (/^\/maps\/?$/.test(url.pathname) || (url.hostname.startsWith('maps.') && url.pathname === '/'));
  if (!isGoogle || !(older || url.pathname.startsWith('/maps/dir'))) {
    throw new LinkError(`${HOW_TO_GET} This is not a Google Maps directions link.`);
  }
  const link = older ? fromOlderQuery(url.searchParams)
    : url.searchParams.has('destination') ? fromQuery(url.searchParams) : fromPath(url.pathname);
  if (link.stops.length > MOST_PLACES) {
    throw new LinkError(`Plan the trip in shorter parts. This link has ${link.stops.length} places, and the app takes at most ${MOST_PLACES}.`);
  }
  const [start, ...others] = link.stops;
  if (others.length > 0 && !others.some(isMissing) && isOwnLocation(start)) {
    // A position in the link itself is where the trip was planned from.
    const from = start.lat === undefined ? position : { lat: start.lat, lon: start.lon };
    if (!from) {
      throw new MissingStartError('This link starts from “Your location”, and Google does not say where that is. Use your current position, or type a start in Google Maps and copy the link again.');
    }
    return { ...link, stops: [{ name: 'Your location', ...from }, ...others] };
  }
  if (link.stops.length < 2 || link.stops.some(isMissing)) {
    throw new LinkError(`In Google Maps, open Directions and type a start and a destination instead of “Your location”, then tap Share, then Copy link. ${SHORT_WORKS} This link has no fixed start or destination.`);
  }
  return link;
}

// The place in a link to only one, as the phone app and the website share it.
function findPlace({ hostname, pathname, searchParams: query }) {
  const isMaps = /^\/maps\/?$/.test(pathname) || (hostname.startsWith('maps.') && pathname === '/');
  // The view of the map and its data can stand where the name would be.
  const [, inPath] = pathname.match(/^\/maps\/place\/(?!@-?\d|data=)([^/]+)/) ?? [];
  const name = inPath ? decode(inPath) : isMaps && !query.has('daddr') ? query.get('q')?.trim() : /^\/maps\/search\/?$/.test(pathname) ? query.get('query')?.trim() : '';
  if (!name) return null;
  const [, lat, lon] = pathname.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/)?.map(Number) ?? [];
  return lat !== undefined && isPosition(lat, lon) ? { name, lat, lon } : toStop(name);
}

function fromQuery(query) {
  const names = [query.get('origin') ?? '', ...(query.get('waypoints') ?? '').split('|').filter(Boolean), query.get('destination')];
  const avoid = (query.get('avoid') ?? '').split(/[,|]/);
  return { stops: names.map(toStop), mode: query.get('travelmode') ?? 'driving', avoid: AVOIDABLE.filter((road) => avoid.includes(road)) };
}

// The older form, which the iPhone app still shares. `geocode` has one code for
// each stop, and some can be empty.
function fromOlderQuery(query) {
  const stops = [query.get('saddr') ?? '', ...query.get('daddr').split(/\s+to:/)].map(toStop);
  const codes = (query.get('geocode') ?? '').split(';');
  if (codes.length === stops.length) codes.forEach((code, i) => Object.assign(stops[i], readGeocode(code)));
  // One letter for the way of travelling, if any, then one for each thing to avoid.
  const [, mode, avoid] = (query.get('dirflg') ?? '').match(/^([dbwr]?)(.*)$/s);
  return {
    stops,
    mode: { b: 'bicycling', w: 'walking', r: 'transit' }[mode] ?? 'driving',
    avoid: AVOIDABLE.filter((road) => avoid.includes(road[0])),
  };
}

// A code starts with the latitude and longitude in millionths of a degree, each
// after a marker byte.
function readGeocode(code) {
  let bytes;
  try {
    bytes = Uint8Array.from(atob(code.replace(/-/g, '+').replace(/_/g, '/')), (char) => char.charCodeAt(0));
  } catch {
    return null;
  }
  if (bytes.length < 10 || bytes[0] !== 0x15 || bytes[5] !== 0x1d) return null;
  const view = new DataView(bytes.buffer);
  const lat = view.getInt32(1, true) / 1e6;
  const lon = view.getInt32(6, true) / 1e6;
  return isPosition(lat, lon) ? { lat, lon } : null;
}

function fromPath(pathname) {
  const parts = pathname.split('/').slice(3);
  const end = parts.findIndex((part) => /^@-?\d|^data=/.test(part));
  const names = end === -1 ? parts : parts.slice(0, end);
  if (end === -1 && names.at(-1) === '') names.pop();
  const stops = names.map((part) => toStop(decode(part)));

  const data = parts.find((part) => part.startsWith('data='));
  const directions = data ? findDirections(parseData(decode(data.slice(5)))) : null;
  if (!directions) return { stops, mode: 'driving', avoid: [] };

  const places = directions.filter((item) => item.id === '1' && item.children);
  if (places.length === stops.length) {
    places.forEach((place, i) => {
      const point = place.children.find((item) => item.id === '2' && item.children)?.children;
      const lon = Number(point?.find((item) => item.id === '1' && item.type === 'd')?.value);
      const lat = Number(point?.find((item) => item.id === '2' && item.type === 'd')?.value);
      if (isPosition(lat, lon)) Object.assign(stops[i], { lat, lon });
    });
  }
  const mode = directions.find((item) => item.id === '3' && item.type === 'e');
  const settings = directions.find((item) => item.id === '2' && item.children)?.children ?? [];
  const avoid = AVOIDABLE.filter((road, i) => settings.some((item) => item.id === String(i + 1) && item.type === 'b' && item.value === '1'));
  return { stops, mode: MODES[mode?.value] ?? 'driving', avoid };
}

function decode(part) {
  try {
    return decodeURIComponent(part.replace(/\+/g, ' ')).trim();
  } catch {
    return part;
  }
}

function isOwnLocation({ name }) {
  return !name || /^(my|your|current) location$/i.test(name);
}

// “Your location” is only a place if the link also has its position.
function isMissing(stop) {
  return stop.lat === undefined && isOwnLocation(stop);
}

function toStop(name) {
  const match = name.trim().match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
  if (match && isPosition(Number(match[1]), Number(match[2]))) {
    return { name: name.trim(), lat: Number(match[1]), lon: Number(match[2]) };
  }
  return { name: name.trim() };
}

function isPosition(lat, lon) {
  return Math.abs(lat) <= 90 && Math.abs(lon) <= 180;
}

// The data part is a flattened tree: "!2m3" is item 2, holding the next 3 items.
function parseData(data) {
  const tokens = data.split('!').slice(1);
  let next = 0;
  const read = (end) => {
    const items = [];
    while (next < end) {
      const [, id, type, value] = tokens[next++].match(/^(\d+)([a-z])(.*)$/s) ?? [];
      const item = { id, type, value };
      if (type === 'm') item.children = read(Math.min(end, next + Number(value)));
      items.push(item);
    }
    return items;
  };
  return read(tokens.length);
}

function findDirections(items) {
  const inner = (list) => list?.find((item) => item.id === '4' && item.children)?.children;
  return inner(inner(items)) ?? null;
}
