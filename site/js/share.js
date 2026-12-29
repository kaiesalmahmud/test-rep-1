// Writes the trip on the page into a link, and reads it back. Everything sits
// after the “#”, which browsers keep to themselves, so the host never sees it.

export function makeShareLink(page, { link, leave, units, length, from, stays = [], waffles, picks = [], scenic, scenicPicks = [] }) {
  const parts = new URLSearchParams({ link: cleanLink(link), leave, length: Math.round(length) });
  if (from) parts.set('from', writePlace(from));
  // Minutes at each stop of the link.
  if (stays.some((stay) => stay > 0)) parts.set('stays', stays.join('_'));
  if (waffles) parts.set('waffles', picks.map(writePick).join('_'));
  if (scenic) parts.set('scenic', scenicPicks.map(writePick).join('_'));
  parts.set('units', units);
  return `${page.split('#')[0]}#${parts}`;
}

// What tells one trip from another: its link, and its start if the link has none.
// It stays the same when the trip comes back from a shared link.
export function tripId(link, from) {
  return [cleanLink(link), ...(from ? [writePlace(from)] : [])].join(' ');
}

// Shared text often has words around the link.
function cleanLink(text) {
  return text.match(/https?:\/\/\S+/)?.[0] ?? text.trim();
}

// The trip in the part after the “#”, or null if there is none. Parts that make
// no sense are left out.
export function readShareLink(hash) {
  const parts = new URLSearchParams(hash.replace(/^#/, ''));
  const link = parts.get('link');
  if (!link) return null;
  const number = (name) => (/^\d{1,10}$/.test(parts.get(name) ?? '') ? Number(parts.get(name)) : undefined);
  return {
    link,
    leave: number('leave'),
    length: number('length'),
    units: ['imperial', 'metric'].find((units) => units === parts.get('units')),
    from: readPlace(parts.get('from') ?? '') ?? undefined,
    stays: parts.get('stays')?.split('_').map(readStay) ?? [],
    waffles: parts.has('waffles'),
    picks: readPicks(parts.get('waffles')),
    scenic: parts.has('scenic'),
    scenicPicks: readPicks(parts.get('scenic')),
  };
}

// When to leave, in seconds. `typed` is the time in the form, and `shared` the
// exact one from a shared link, if that is the trip being shown.
export function chooseDeparture(typed, shared, now) {
  // Whole minutes, like the form, so a suggested time is checked unchanged.
  const minute = Math.floor(now / 60) * 60;
  const anHourAgo = minute - 3600;
  if (shared === undefined) return { departure: Math.max(typed, anHourAgo), isUnderWay: false, isOld: false };
  // Someone following a shared trip sees it as planned while it is under way.
  const isOld = shared < minute - 24 * 3600;
  return { departure: isOld ? minute : shared, isUnderWay: !isOld && shared < anHourAgo, isOld };
}

function writePlace({ lat, lon }) {
  return `${Number(lat.toFixed(5))},${Number(lon.toFixed(5))}`;
}

// A place to stop at, with the minutes spent there unless they are the usual.
function writePick({ stay, ...place }) {
  return writePlace(place) + (stay === undefined ? '' : `,${stay}`);
}

function readPicks(text) {
  return (text ?? '').split('_').map(readPick).filter(Boolean);
}

function readPick(text) {
  const [, position, , minutes] = text.match(/^([^,]*,[^,]*)(,(.*))?$/) ?? [];
  const place = position && readPlace(position);
  const stay = readStay(minutes);
  return place && { ...place, ...(stay === undefined ? {} : { stay }) };
}

function readStay(text = '') {
  return /^\d{1,3}$/.test(text) && Number(text) <= 720 ? Number(text) : undefined;
}

function readPlace(text) {
  const [, lat, lon] = text.match(/^(-?\d{1,2}(?:\.\d+)?),(-?\d{1,3}(?:\.\d+)?)$/) ?? [];
  return lat !== undefined && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat: Number(lat), lon: Number(lon) } : null;
}
