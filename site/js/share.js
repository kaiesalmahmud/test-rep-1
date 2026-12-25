// Writes the trip on the page into a link, and reads it back. Everything sits
// after the “#”, which browsers keep to themselves, so the host never sees it.

export function makeShareLink(page, { link, leave, units, length, from, waffles, picks = [] }) {
  const parts = new URLSearchParams({ link: link.match(/https?:\/\/\S+/)?.[0] ?? link.trim(), leave, length: Math.round(length) });
  if (from) parts.set('from', writePlace(from));
  if (waffles) parts.set('waffles', picks.map(writePlace).join('_'));
  parts.set('units', units);
  return `${page.split('#')[0]}#${parts}`;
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
    waffles: parts.has('waffles'),
    picks: (parts.get('waffles') ?? '').split('_').map(readPlace).filter(Boolean),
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

function readPlace(text) {
  const [, lat, lon] = text.match(/^(-?\d{1,2}(?:\.\d+)?),(-?\d{1,3}(?:\.\d+)?)$/) ?? [];
  return lat !== undefined && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat: Number(lat), lon: Number(lon) } : null;
}
