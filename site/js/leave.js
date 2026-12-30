// Compares times to leave over the coming days, and works back from an arrival.

const HOUR = 3600;
const DAY = 24 * HOUR;
const EVERY = 3 * HOUR;
const MOST_DAYS = 7;
const SLIDE_EVERY = HOUR / 2;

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

// The times on the slider, and the place among them of the one closest to
// `departure`. They are now and each half hour of the next day by the clock at the
// start, or the day of a departure after that. They end where `rate` gives null.
export function slideTimes({ now, departure, offsetAt, rate }) {
  const isSoon = departure <= now + DAY;
  const local = (seconds) => seconds + offsetAt(seconds);
  const start = isSoon ? Math.floor(local(now) / SLIDE_EVERY + 1) * SLIDE_EVERY - offsetAt(now) : toMoment(Math.floor(local(departure) / DAY) * DAY, offsetAt);
  const all = [...(isSoon ? [now] : []), ...Array.from({ length: DAY / SLIDE_EVERY }, (_, i) => start + i * SLIDE_EVERY)].map((time) => ({ departure: time, level: rate(time) }));
  const end = all.findIndex(({ level }) => level === null);
  const times = end < 0 ? all : all.slice(0, end);
  const gap = (i) => Math.abs(times[i].departure - departure);
  return { times, chosen: times.reduce((best, _, i) => (gap(i) < gap(best) ? i : best), 0) };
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
