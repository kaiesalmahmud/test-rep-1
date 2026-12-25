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

function writePlace({ lat, lon }) {
  return `${Number(lat.toFixed(5))},${Number(lon.toFixed(5))}`;
}

function readPlace(text) {
  const [, lat, lon] = text.match(/^(-?\d{1,2}(?:\.\d+)?),(-?\d{1,3}(?:\.\d+)?)$/) ?? [];
  return lat !== undefined && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat: Number(lat), lon: Number(lon) } : null;
}
