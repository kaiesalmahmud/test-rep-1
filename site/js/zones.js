// Keeps the clock right along a drive that changes time zones.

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

// `style` is 'longGeneric' for “Central Time”, or 'short' for “CST”.
export function nameZone({ zone, arrival }, style) {
  try {
    return new Intl.DateTimeFormat(undefined, { timeZone: zone, timeZoneName: style }).formatToParts(arrival * 1000).find(({ type }) => type === 'timeZoneName').value;
  } catch {
    return '';
  }
}

// Notes on each forecast `since` when on the trip its clock holds, and returns the
// places where the clock changes. That is at a state line where it must be, and
// otherwise halfway between two forecasts.
export function markZones(forecasts, lines) {
  forecasts[0].since = 0;
  return forecasts.slice(1).flatMap((forecast, i) => {
    const before = forecasts[i];
    const line = lines.filter(({ time }) => time > before.time && time <= forecast.time);
    const isExact = line.length === 1 && ![line[0].from, line[0].to].some((state) => SPLIT.includes(state));
    const middle = Object.fromEntries(['lat', 'lon', 'time', 'distance'].map((name) => [name, (before[name] + forecast[name]) / 2]));
    const at = isExact ? line[0] : middle;
    forecast.since = at.time;
    const { zone, arrival, offset } = forecast;
    return offset === before.offset ? [] : [{ ...at, zone, arrival, change: offset - before.offset, isExact }];
  });
}
