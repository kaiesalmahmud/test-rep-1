// What the driver asked for, and what the answers of the services make of it. A trip
// has three parts, and nothing here changes any of them or needs a page:
//
// - The plan: the link with its stops and routes, the kinds of stops that are switched
//   on, and when to leave. A place to stop at carries `chosen` and its stay itself.
// - The answers: the weather of the places, the official alerts, and when they came.
// - The drive: what follows from those two, for the page to draw.

import { forecastsAt, compareTimes, bestOf } from './weather.js';
import { gravestOf } from './advice.js';
import { alertsAt } from './alerts.js';
import { samplePoints } from './route.js';
import { departureFor, goodWindows } from './leave.js';
import { pausesOf, shift, shiftStretch, withPauses } from './stops.js';
import { offsetAt } from './zones.js';

// The places chosen in the app to stop at, of the kinds that are switched on.
export function chosenOn({ route, kinds }) {
  return [...(kinds.waffles ? route.waffles ?? [] : []), ...(kinds.scenic ? route.scenic ?? [] : [])]
    .filter((place) => place.chosen).sort((a, b) => a.distance - b.distance);
}

// The way with its stops worked in: where the driver is at what time.
export function timeDrive(plan) {
  const { stops, route } = plan;
  const pauses = pausesOf(stops, route, chosenOn(plan));
  return { pauses, road: withPauses(route.points, pauses), samples: samplePoints(route.points, route.duration).map((sample) => shift(sample, pauses)) };
}

// Null if the forecast does not reach that far. `now` is in seconds, like every time here.
export function driveOf(plan, answers, now) {
  const timed = timeDrive(plan);
  const forecasts = forecastsAt(timed.samples, answers.places, plan.departure);
  if (!forecasts) return null;
  return { ...timed, forecasts, ...betterFor(plan, answers, timed, now) };
}

// A better time to leave, if there is one. An alert can miss it or meet it, so there is
// none until they are known, and none once the drive has begun.
export function betterFor({ departure, isByArrival, isUnderWay }, { places, official }, { samples, pauses }, now) {
  if (official.isPending) return { better: null, hoursCompared: 0 };
  const found = compareTimes(samples, places, departure, { isEarlier: isByArrival, notBefore: now, alertsFor: (then) => alertsFor({ official, pauses }, then) });
  return isUnderWay ? { ...found, better: null } : found;
}

// What to offer instead of a rough drive, the better time first: at most two times to
// leave, each with the `window` of good times around it if there is one. `times` are
// those of the slider, with the level of each.
export function goodTimes(plan, { places, official }, { better, forecasts, samples, pauses }, times) {
  const alertsOf = (then) => alertsFor({ official, pauses }, then);
  if (official.isPending || plan.isUnderWay || gravestOf(forecasts, alertsOf(forecasts)).level === 0) return [];
  // Later would miss the arrival that was asked for.
  const inTime = plan.isByArrival ? times.filter(({ departure }) => departure <= plan.departure) : times;
  const windows = goodWindows(inTime);
  const around = windows.find(({ from, to }) => better && better.departure >= from && better.departure <= to);
  const others = windows.filter((window) => window !== around).map((window) => {
    const within = inTime.map(({ departure }) => departure).filter((departure) => departure >= window.from && departure <= window.to);
    return { ...bestOf(samples, places, plan.departure, within, alertsOf), window };
  }).sort((a, b) => a.cost - b.cost);
  return [...(better ? [{ ...better, window: around }] : []), ...others].slice(0, 2);
}

// What a change at a stop does to the trip: how many seconds longer it takes, whether it
// leaves at another time, how late it gets there, and what is new to beware of, which is
// an official alert or else the worst point.
export function stopImpact(before, after, official) {
  const alertsOf = ({ drive }) => alertsFor({ official, pauses: drive.pauses }, drive.forecasts);
  const durationOf = ({ drive }) => drive.samples.at(-1).time;
  const known = alertsOf(before);
  const alerts = alertsOf(after);
  const { arriveBy, isByArrival, departure } = after.plan;
  const [was, is] = [gravestOf(before.drive.forecasts, []), gravestOf(after.drive.forecasts, [])];
  return {
    longer: durationOf(after) - durationOf(before),
    isMoved: departure !== before.plan.departure,
    late: arriveBy && !isByArrival ? Math.max(departure - leavingFor(arriveBy, after.drive.forecasts, durationOf(after)), 0) : 0,
    alert: alerts.find(({ event, level }) => !known.some((other) => other.event === event && other.level >= level)) ?? null,
    worst: is.level > was.level ? is.worst : null,
  };
}

// The alerts met on the drive, for this or another departure.
export function alertsFor({ official, pauses }, forecasts) {
  const alerts = official.alerts.map(({ stretches, ...alert }) => ({ ...alert, stretches: stretches.flatMap((stretch) => shiftStretch(stretch, pauses)) }));
  return alertsAt(alerts, forecasts[0].arrival, forecasts.at(-1).drive / (forecasts.length - 1));
}

// How far the clock at a point is from UTC at any moment.
export function clockOf({ zone, offset }) {
  return (seconds) => offsetAt(zone, seconds, offset);
}

// When to leave to be there at a time of the clock where the trip ends.
export function leavingFor(wanted, forecasts, duration) {
  return departureFor(wanted, clockOf(forecasts.at(-1)), duration);
}

// The same plan with another time to leave. `isByArrival` says that the time follows
// from the one to arrive, which no longer counts once the drive has begun.
export function leaveAt(plan, departure, { arriveBy = plan.arriveBy, isByArrival = false, isUnderWay = false } = {}) {
  const wanted = isUnderWay ? null : arriveBy;
  return {
    ...plan,
    departure,
    isUnderWay,
    arriveBy: wanted,
    isByArrival: isByArrival && !isUnderWay,
    // Late since the route was chosen, or only since a stop was.
    isRouteLate: plan.isRouteLate && Boolean(wanted) && !isByArrival,
  };
}

// The same plan after a stop has changed. It leaves earlier to arrive on time, as long as
// that is not before `now`. `isLate` says that it is.
export function countStops(plan, { forecasts }, now, hasStarted) {
  const isUnderWay = plan.isUnderWay || hasStarted;
  const wanted = isUnderWay ? null : plan.arriveBy;
  const latest = wanted ? leavingFor(wanted, forecasts, timeDrive(plan).samples.at(-1).time) : null;
  // Who left on time a moment ago is not late.
  const isLate = Boolean(wanted) && latest < now && latest < plan.departure;
  const departure = wanted && latest >= now ? latest : plan.departure;
  return { plan: leaveAt(plan, departure, { isByArrival: Boolean(wanted) && !isLate, isUnderWay }), isLate };
}
