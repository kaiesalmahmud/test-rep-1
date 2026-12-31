// Compares times to leave over the coming days, and works back from an arrival.

const HOUR = 3600;
const DAY = 24 * HOUR;
const EVERY = 3 * HOUR;
const MOST_DAYS = 7;
export const SLIDE_EVERY = HOUR / 2;
const SIGN_GAP = 14; // Percent of the slider that one sign takes.

// Days of times to leave, by the clock at the start. `offsetAt(seconds)` is how
// far that clock is from UTC, which can change on the way. `rate(departure)` gives
// how rough that drive is, or null without a forecast. Times before `now` are null
// too, and days without any are left out.
export function leaveTable({ now, offsetAt, rate }) {
  const today = Math.floor((now + offsetAt(now)) / DAY) * DAY;
  return Array.from({ length: MOST_DAYS }, (_, day) => ({
    start: toMoment(today + day * DAY, offsetAt),
    times: Array.from({ length: DAY / EVERY }, (_, i) => {
      const departure = toMoment(today + day * DAY + i * EVERY, offsetAt);
      return { departure, level: departure < now ? null : rate(departure) };
    }),
  })).filter(({ times }) => times.some(({ level }) => level !== null));
}

// The departures on the slider: now and each half hour of the next day by the clock
// at the start, or the whole day of a departure after that.
export function slideRange({ now, departure, offsetAt }) {
  const isSoon = departure <= now + DAY;
  const local = (seconds) => seconds + offsetAt(seconds);
  const day = Math.floor(local(departure) / DAY) * DAY;
  const [from, to] = isSoon
    ? [Math.floor(local(now) / SLIDE_EVERY + 1) * SLIDE_EVERY - offsetAt(now), now + DAY + 1]
    // A day on which the clock changes is an hour shorter or longer.
    : [toMoment(day, offsetAt), toMoment(day + DAY, offsetAt)];
  return [...(isSoon ? [now] : []), ...Array.from({ length: Math.ceil((to - from) / SLIDE_EVERY) }, (_, i) => from + i * SLIDE_EVERY)];
}

// Whether the slider can keep its range for this departure, so that the knob stays
// under the finger. Not once its first times are over.
export function fitsSlide(range, departure, now) {
  return range.length > 0 && range[0] > now - 600 && departure >= range[0] && departure < range.at(-1) + SLIDE_EVERY;
}

// The place on the slider of the time closest to a departure.
export function closestSlide(times, departure) {
  const gap = (i) => Math.abs(times[i].departure - departure);
  return times.reduce((best, _, i) => (gap(i) < gap(best) ? i : best), 0);
}

// The stretches of the slider with one level, in percent of its length.
export function slideLevels(times) {
  const parts = [];
  times.forEach(({ level }, i) => {
    const to = Math.min(100, (100 * (i + 0.5)) / (times.length - 1));
    if (parts.at(-1)?.level === level) parts.at(-1).to = to;
    else parts.push({ level, from: parts.at(-1)?.to ?? 0, to });
  });
  return parts;
}

// Where the worst stretches of the slider have their sign, the longest ones first where
// they are too close to each other. None if the drive is fine at any time.
export function slideSigns(parts) {
  const worst = Math.max(...parts.map(({ level }) => level));
  const signs = [];
  if (worst === 0) return signs;
  for (const { level, from, to } of parts.filter((part) => part.level === worst).sort((a, b) => (b.to - b.from) - (a.to - a.from))) {
    const at = (from + to) / 2;
    if (signs.every((other) => Math.abs(other.at - at) >= SIGN_GAP)) signs.push({ level, at });
  }
  return signs.sort((a, b) => a.at - b.at);
}

// The good times in a row, from the first to the last one. A single time is no window.
export function goodWindows(times) {
  const windows = [];
  times.forEach(({ departure, level }, i) => {
    if (level !== 0) return;
    if (times[i - 1]?.level === 0) windows.at(-1).to = departure;
    else windows.push({ from: departure, to: departure });
  });
  return windows.filter(({ from, to }) => to > from);
}

// Where the slider has a tick, in percent of its length: at each three hours of the
// clock, such as noon and 3 PM.
export function slideTicks(times, offsetAt) {
  return times.flatMap(({ departure }, i) => ((departure + offsetAt(departure)) % EVERY === 0 ? [(100 * i) / (times.length - 1)] : []));
}

// When to leave to arrive at the time in the field, which is by the clock at the
// end of the trip, in whole minutes. Null if the field is empty.
export function departureFor(field, offsetAt, duration) {
  const local = Date.parse(`${field}Z`) / 1000;
  return Number.isNaN(local) ? null : Math.floor((toMoment(local, offsetAt) - duration) / 60) * 60;
}

// The moment at which a clock shows a time. The first guess can be on the wrong
// side of a change of the clock. For a time that the clock skips, one of the two is
// before the change, and the later one is the time that it shows instead.
function toMoment(local, offsetAt) {
  const guess = local - offsetAt(local);
  const moment = local - offsetAt(guess);
  return offsetAt(moment) === offsetAt(guess) ? moment : Math.max(guess, moment);
}
