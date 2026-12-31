// Keeps the clock right along a drive that changes time zones.

import { shiftTime } from './stops.js';

// States that lie in more than one zone, so a change is not always at their line.
const SPLIT = ['Alaska', 'Florida', 'Idaho', 'Indiana', 'Kansas', 'Kentucky', 'Michigan', 'Nebraska', 'North Dakota', 'Oregon', 'South Dakota', 'Tennessee', 'Texas'];
const clocks = new Map();

// Seconds from UTC in a zone at a moment. `usual` is for a zone that the browser
// does not know.
export function offsetAt(zone, seconds, usual) {
  if (!zone) return usual;
  try {
    if (!clocks.has(zone)) clocks.set(zone, new Intl.DateTimeFormat('en-US', { timeZone: zone, timeZoneName: 'longOffset' }));
    const [, sign, hours, minutes] = clocks.get(zone).format(seconds * 1000).match(/GMT(?:([+-])(\d\d):(\d\d))?/);
    return sign ? (sign === '-' ? -1 : 1) * (Number(hours) * 3600 + Number(minutes) * 60) : 0;
  } catch {
    return usual;
  }
}

// Whether a weekday alone could be of another week, by the clock on the spot.
export function isFarDay({ arrival, offset, zone }, now) {
  const dayOf = (seconds, by) => Math.floor((seconds + by) / 86400);
  // The clock can have been, or still be, another today.
  return Math.abs(dayOf(arrival, offset) - dayOf(now, offsetAt(zone, now, offset))) > 6;
}

// `style` is 'longGeneric' for “Central Time”, or 'short' for “CST”.
export function nameZone({ zone, arrival }, style) {
  if (!zone) return '';
  try {
    return new Intl.DateTimeFormat(undefined, { timeZone: zone, timeZoneName: style }).formatToParts(arrival * 1000).find(({ type }) => type === 'timeZoneName').value;
  } catch {
    return '';
  }
}

// Notes on each forecast `since` when on the trip its clock holds, and returns the
// places where the clock changes. That is at a state line where it must be, and
// otherwise halfway between two forecasts.
export function markZones(forecasts, lines, pauses = []) {
  forecasts[0].since = 0;
  return forecasts.slice(1).flatMap((forecast, i) => {
    const before = forecasts[i];
    const line = lines.filter(({ time }) => time > before.time && time <= forecast.time);
    const { zone, arrival, offset } = forecast;
    // If both zones show the same time at the line, it is daylight saving that
    // starts or ends.
    const crossing = line.length === 1 ? before.arrival + line[0].time - before.time : arrival;
    const isBorder = offsetAt(before.zone, crossing, before.offset) !== offsetAt(zone, crossing, offset);
    const isExact = isBorder && line.length === 1 && ![line[0].from, line[0].to].some((state) => !state || SPLIT.includes(state));
    const at = isExact ? line[0] : halfway(before, forecast, pauses);
    forecast.since = at.time;
    return offset === before.offset ? [] : [{ ...at, zone, arrival, change: offset - before.offset, isExact }];
  });
}

function halfway(before, after, pauses) {
  const [from, to] = [before, after].map(({ time, drive = time }) => drive);
  const mix = (name) => (before[name] + after[name]) / 2;
  return { lat: mix('lat'), lon: mix('lon'), distance: mix('distance'), drive: (from + to) / 2, time: shiftTime((from + to) / 2, pauses) };
}
