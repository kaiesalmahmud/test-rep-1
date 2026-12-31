// Works the time spent at stops into a drive. A pause has the driving time where
// it falls, the `place`, the seconds it takes, and when it `starts` and `ends` on the trip.

export const STAYS = [0, 15, 30, 45, 60, 90, 120, 180, 240, 360, 480, 600, 720]; // Minutes to choose from.
export const USUAL_STAY = 30; // For a stop that is added here.

// The pauses of a trip, in order. `via` is where the route meets the stops of
// the link, and `places` are the ones added here.
export function pausesOf(stops, { via, duration }, places) {
  const own = stops.slice(1, -1).map((stop, i) => ({ ...via[i], place: stop, seconds: (stop.stay ?? 0) * 60 }));
  const added = places.filter(({ chosen }) => chosen).map((place) => ({ time: place.time, place, seconds: (place.stay ?? USUAL_STAY) * 60 + (place.detour ?? 0) }));
  let waited = 0;
  return [...own, ...added]
    .filter(({ seconds }) => seconds > 0)
    // Before the very end, or it would not delay the arrival.
    .map((pause) => ({ ...pause, time: Math.min(pause.time, duration - 1) }))
    .sort((a, b) => a.time - b.time)
    .map((pause) => {
      const starts = pause.time + waited;
      waited += pause.seconds;
      return { ...pause, starts, ends: starts + pause.seconds };
    });
}

// The seconds since leaving, breaks included, when the drive reaches a place.
// At a stop itself, this is the arrival there.
export function shiftTime(time, pauses) {
  return pauses.reduce((total, pause) => total + (pause.time < time ? pause.seconds : 0), time);
}

// The same place with its time shifted. `drive` keeps the driving time.
export function shift(point, pauses) {
  return { ...point, drive: point.time, time: shiftTime(point.time, pauses) };
}

// The line of the route, standing still at each pause.
export function withPauses(points, pauses) {
  const line = [];
  let next = 0;
  points.forEach((point, i) => {
    for (; next < pauses.length && pauses[next].time < point.time; next++) line.push(...standing(pauses[next], points[i - 1] ?? point, point));
    line.push(shift(point, pauses));
  });
  return line;
}

// Cuts a stretch of road where the drive stops on it, so that every part is
// either driving or standing still.
export function shiftStretch({ from, to, ...rest }, pauses) {
  const inside = pauses.filter(({ time }) => time > from.time && time < to.time);
  const edges = [shift(from, pauses), ...inside.flatMap((pause) => standing(pause, from, to)), shift(to, pauses)];
  return edges.slice(1).map((edge, i) => ({ ...rest, from: edges[i], to: edge }));
}

// Arriving at a pause and leaving again, on the road between two points.
function standing({ time, starts, ends }, from, to) {
  const part = (time - from.time) / (to.time - from.time || 1);
  const mix = (name) => from[name] + (to[name] - from[name]) * part;
  const place = { lat: mix('lat'), lon: mix('lon'), distance: mix('distance'), drive: time };
  return [{ ...place, time: starts }, { ...place, time: ends }];
}

// A link can give a stop only as numbers, which tell a reader nothing. So does “Your
// location” when it was that of somebody else, who shared the trip.
export function isPositionOnly({ name, isShared }) {
  return isShared || /^-?\d+(\.\d+)?\s*,\s*-?\d+(\.\d+)?$/.test(name);
}

// What to call a stop. `town` is a town close to it, once that is known.
export function nameStop({ name, lat, lon, town, isShared }) {
  if (!isPositionOnly({ name, isShared })) return name;
  return town ? `near ${town}` : isShared ? 'shared start' : `${lat.toFixed(2)}, ${lon.toFixed(2)}`;
}

// The town alone out of an American or Canadian address, which is long to read.
function nameTown(name) {
  const parts = name.split(/,\s*/).filter((part) => !/^(USA|United States|Canada)$/.test(part));
  const state = parts.findIndex((part) => /^[A-Z]{2}(\s+(\d{5}(-\d{4})?|[A-Z]\d[A-Z]\s?\d[A-Z]\d))?$/.test(part));
  return state > 0 && state === parts.length - 1 ? parts[state - 1] : name;
}

// The names of a trip's stops in a row. `isShort` leaves out streets and states, unless
// two of the towns would then have the same name.
export function nameTrip(stops, isShort = false) {
  const full = stops.map(nameStop);
  const short = full.map(nameTown);
  const name = (isShort && new Set(short).size === short.length ? short : full).join(' to ');
  return isPositionOnly(stops[0]) ? name.charAt(0).toUpperCase() + name.slice(1) : name;
}
