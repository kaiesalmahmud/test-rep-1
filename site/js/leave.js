// Compares times to leave over the coming days, and works back from an arrival.

const HOUR = 3600;
const DAY = 24 * HOUR;
const EVERY = 3 * HOUR;
const MOST_DAYS = 7;

// Days of times to leave, by the clock at the start, which is `offset` seconds
// from UTC. `rate(departure)` gives how rough that drive is, or null without a
// forecast. Times before `now` are null too, and days without any are left out.
export function leaveTable({ now, offset, rate }) {
  const today = Math.floor((now + offset) / DAY) * DAY - offset;
  return Array.from({ length: MOST_DAYS }, (_, day) => ({
    start: today + day * DAY,
    times: Array.from({ length: DAY / EVERY }, (_, i) => {
      const departure = today + day * DAY + i * EVERY;
      return { departure, level: departure < now ? null : rate(departure) };
    }),
  })).filter(({ times }) => times.some(({ level }) => level !== null));
}

// When to leave to arrive at the time in the field, which is by the clock at the
// end of the trip. Null if the field is empty.
export function departureFor(field, offset, duration) {
  const local = Date.parse(`${field}Z`) / 1000;
  return Number.isNaN(local) ? null : local - offset - duration;
}
